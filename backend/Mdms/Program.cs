using Mdms.Data;
using Mdms.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Keep API diagnostics available in the console without requiring Windows Event Log permissions.
builder.Logging.ClearProviders();
builder.Logging.AddConsole();

builder.Services.AddControllers();
builder.Services.AddSwaggerGen();
builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
        context.ProblemDetails.Extensions["traceId"] = context.HttpContext.TraceIdentifier;
});

var connectionString = builder.Configuration.GetConnectionString("Default")
    ?? throw new InvalidOperationException("ConnectionStrings:Default is not configured.");
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString));
builder.Services.AddScoped(typeof(IResourceReadService<>), typeof(ResourceReadService<>));

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy => policy
        .WithOrigins("http://localhost:5173", "http://127.0.0.1:5173")
        .AllowAnyHeader()
        .AllowAnyMethod()
        .WithExposedHeaders("X-Total-Count"));
});

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();

    // Development only: create/upgrade the tables, then fill them from db.json if empty.
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    var dbJson = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "db.json"));
    await DbSeeder.SeedAsync(db, dbJson, app.Logger);
}

app.UseExceptionHandler();
app.UseCors("Frontend");
app.MapControllers();

app.MapGet("/health", async (AppDbContext db, ILogger<Program> logger, HttpContext context, CancellationToken cancellationToken) =>
{
    try
    {
        if (await db.Database.CanConnectAsync(cancellationToken))
            return (IResult)Results.Ok(new { status = "ok", database = "connected" });
    }
    catch (Exception exception)
    {
        logger.LogError(exception, "Database health check failed.");
    }

    return Results.Problem(
        title: "Database unavailable",
        detail: "The API cannot connect to its database.",
        statusCode: StatusCodes.Status503ServiceUnavailable,
        extensions: new Dictionary<string, object?> { ["traceId"] = context.TraceIdentifier });
});

app.Run();
