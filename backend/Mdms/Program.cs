using System.Text;
using Mdms.Data;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Mdms.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseNpgsql(builder.Configuration.GetConnectionString("Default")));
builder.Services.AddScoped<BillingService>();
builder.Services.AddScoped<AuditService>();
builder.Services.AddScoped<IEmailSender, SmtpEmailSender>();
builder.Services.AddHostedService<OverdueBillsWorker>();
builder.Services.AddScoped<IPaymentGateway, MockPaymentGateway>();
builder.Services.AddScoped<PaymentService>();
builder.Services.AddScoped<NotificationDispatchService>();
builder.Services.AddScoped<AlertEngineService>();
builder.Services.AddScoped<ReadingIngestionService>();
builder.Services.AddHostedService<AlertMonitorWorker>();

builder.Services.AddCors(o => o.AddPolicy("Frontend", p => p
    .WithOrigins("https://mdms-beta.vercel.app","http://localhost:5173")
    .AllowAnyHeader()
    .AllowAnyMethod()
    .WithExposedHeaders("X-Total-Count")));

// ---- Login tokens (JWT) ----
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32)
    throw new InvalidOperationException("Set Jwt:Key (at least 32 characters) in appsettings.Development.json.");

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false; // keep claim names exactly as we wrote them: sub, role, zoneId
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidateAudience = true,
            ValidAudience = builder.Configuration["Jwt:Audience"],
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero,
            RoleClaimType = "role",
            NameClaimType = "name",
        };
    });
builder.Services.AddAuthorization();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();

    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    await db.Database.ExecuteSqlRawAsync("""
        ALTER TABLE "Alerts" ADD COLUMN IF NOT EXISTS "Rule" text NOT NULL DEFAULT '';
        ALTER TABLE "Alerts" ADD COLUMN IF NOT EXISTS "UpdatedBy" text NULL;
        ALTER TABLE "Alerts" ADD COLUMN IF NOT EXISTS "UpdatedAt" timestamp with time zone NULL;
        ALTER TABLE "Alerts" ADD COLUMN IF NOT EXISTS "Note" text NULL;
        CREATE TABLE IF NOT EXISTS "Messages" (
            "Id" text NOT NULL PRIMARY KEY,
            "UserId" text NULL,
            "Recipient" text NOT NULL DEFAULT '',
            "Channel" text NOT NULL DEFAULT '',
            "Content" text NOT NULL DEFAULT '',
            "Read" boolean NOT NULL DEFAULT false,
            "Sent" boolean NOT NULL DEFAULT false,
            "CreatedAt" timestamp with time zone NOT NULL
        );
        """);

    var jsonPath = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "db.json"));
    await DbSeeder.SeedAsync(db, jsonPath, app.Logger);
    await DbSeeder.EnsureZoneCoordinatesAsync(db, app.Logger);
    await HourlyTopUp.RunAsync(db, app.Logger);
    // Dev only: users without a password get "Mdms@123" (hashed) and a createdAt date.
    var needPassword = await db.Users.Where(u => u.PasswordHash == "").ToListAsync();
    if (needPassword.Count > 0)
    {
        var hash = BCrypt.Net.BCrypt.HashPassword("Mdms@123"); // one hash reused: fine for dev data
        foreach (var u in needPassword)
        {
            u.PasswordHash = hash;
            u.CreatedAt = DateTime.SpecifyKind(u.JoinedAt.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
        }
        await db.SaveChangesAsync();
        app.Logger.LogInformation("Set the dev password for {Count} users.", needPassword.Count);
    }
}

app.UseCors("Frontend");
app.UseAuthentication();   // must come before UseAuthorization
app.UseAuthorization();

app.MapControllers();
app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

app.Run();