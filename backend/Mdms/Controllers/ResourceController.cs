using System.Reflection;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using Mdms.Common;
using Mdms.Contracts;
using Mdms.Data;
using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

[ApiController]
[Authorize]
public abstract class ResourceController<T>(IResourceReadService<T> resources) : ControllerBase where T : class
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private AppDbContext Db => HttpContext.RequestServices.GetRequiredService<AppDbContext>();
    private string Role => User.FindFirstValue(ClaimTypes.Role) ?? "";
    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "";
    private string? ZoneId => User.FindFirstValue("zone_id");

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken)
    {
        try
        {
            var result = await resources.ListAsync(Request.Query, cancellationToken);
            Response.Headers["X-Total-Count"] = result.Total.ToString(System.Globalization.CultureInfo.InvariantCulture);
            return result.Envelope is not null ? Ok(result.Envelope) : Ok(result.Rows);
        }
        catch (InvalidQueryException ex)
        {
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Invalid query parameters", detail: ex.Message);
        }
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(string id, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(id) || id.Length > 128)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Invalid resource id", detail: "The id must be between 1 and 128 characters.");
        var dto = await resources.GetByIdAsync(id, cancellationToken);
        return dto is null ? NotFound() : Ok(dto);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] JsonElement body, CancellationToken ct)
    {
        if (typeof(T) == typeof(AuditLog)) return Forbid();
        T? entity;
        try { entity = body.Deserialize<T>(JsonOptions); }
        catch (JsonException) { return BadRequest(new { message = "The request body is invalid." }); }
        if (entity is null) return BadRequest(new { message = "A request body is required." });
        var actor = await GetActor(ct);
        if (actor is null) return Unauthorized();
        if (!CanCreate(entity, actor)) return Forbid();
        try
        {
            await PrepareCreate(entity, actor, ct);
            Db.Set<T>().Add(entity);
            if (entity is Meter createdMeter)
            {
                var owner = await Db.Users.SingleAsync(x => x.Id == createdMeter.OwnerId, ct);
                var zone = await Db.Zones.SingleAsync(x => x.Id == createdMeter.ZoneId, ct);
                owner.MeterCount = await Db.Meters.CountAsync(x => x.OwnerId == owner.Id, ct) + 1;
                zone.MeterCount = await Db.Meters.CountAsync(x => x.ZoneId == zone.Id, ct) + 1;
            }
            AddAudit(actor, $"Created {typeof(T).Name}", ResourceName());
            await Db.SaveChangesAsync(ct);
            return Ok(ApiDtoMapper.Map(entity));
        }
        catch (InvalidOperationException ex) { return BadRequest(new { message = ex.Message }); }
        catch (UnauthorizedAccessException) { return Forbid(); }
        catch (DbUpdateException ex) when (IsUniqueOrForeignKey(ex)) { return Conflict(new { message = "The record conflicts with an existing id, email or related record." }); }
    }

    [HttpPatch("{id}")]
    public async Task<IActionResult> Update(string id, [FromBody] JsonElement patch, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(id) || id.Length > 128 || patch.ValueKind != JsonValueKind.Object) return BadRequest(new { message = "A valid id and object patch are required." });
        var actor = await GetActor(ct);
        if (actor is null) return Unauthorized();
        var existing = await Db.Set<T>().FindAsync([id], ct);
        if (existing is null) return NotFound();
        if (await resources.GetByIdAsync(id, ct) is null || !CanUpdate(existing, actor)) return Forbid();
        var previousStatus = GetProperty(existing, "Status") as string;
        var previousOwnerId = GetProperty(existing, "OwnerId") as string;
        var previousZoneId = GetProperty(existing, "ZoneId") as string;
        var previousAdminId = GetProperty(existing, "AdminId") as string;
        try
        {
            ApplyPatch(existing, patch, actor);
            await PrepareUpdate(existing, actor, previousStatus, previousOwnerId, previousZoneId, previousAdminId, ct);
            AddAudit(actor, $"Updated {typeof(T).Name}", ResourceName());
            await Db.SaveChangesAsync(ct);
            return Ok(ApiDtoMapper.Map(existing));
        }
        catch (InvalidOperationException ex) { return BadRequest(new { message = ex.Message }); }
        catch (UnauthorizedAccessException) { return Forbid(); }
        catch (DbUpdateException ex) when (IsUniqueOrForeignKey(ex)) { return Conflict(new { message = "The record conflicts with an existing email or related record." }); }
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        var actor = await GetActor(ct);
        if (actor is null) return Unauthorized();
        var entity = await Db.Set<T>().FindAsync([id], ct);
        if (entity is null) return NotFound();
        if (await resources.GetByIdAsync(id, ct) is null || !CanUpdate(entity, actor)) return Forbid();
        var status = typeof(T).GetProperty("Status", BindingFlags.Public | BindingFlags.Instance);
        if (status is null || !status.CanWrite) return Conflict(new { message = "This record is retained and can only be deactivated." });
        status.SetValue(entity, "Deactivated");
        if (entity is AppUser user) user.DeactivatedAt = DateTime.UtcNow;
        AddAudit(actor, $"Deactivated {typeof(T).Name}", ResourceName());
        await Db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task<AppUser?> GetActor(CancellationToken ct) => await Db.Users.SingleOrDefaultAsync(x => x.Id == UserId && x.Status == "Active", ct);

    private bool CanCreate(T entity, AppUser actor)
    {
        if (Role == "enterprise") return entity is not AuditLog and not AuthSession and not PasswordResetToken and not MailRecord;
        if (Role == "zone-admin") return entity switch
        {
            AppUser account => account.Role == "end-user" && (account.ZoneId is null || account.ZoneId == ZoneId),
            Meter meter => meter.ZoneId == ZoneId,
            _ => false,
        };
        return false;
    }

    private bool CanUpdate(T entity, AppUser actor)
    {
        if (entity is AuditLog or AuthSession or PasswordResetToken or MailRecord) return false;
        if (Role == "enterprise") return entity is not AuthSession and not PasswordResetToken and not MailRecord;
        if (Role == "zone-admin") return entity switch
        {
            AppUser account => account.Role == "end-user" && account.ZoneId == ZoneId,
            Meter meter => meter.ZoneId == ZoneId,
            Alert alert => alert.ZoneId == ZoneId,
            ZoneSettings settings => settings.ZoneId == ZoneId,
            AppNotification notification => notification.UserId == UserId,
            _ => false,
        };
        return entity switch
        {
            AppUser account => account.Id == UserId,
            AppNotification notification => notification.UserId == UserId,
            _ => false,
        };
    }

    private void ApplyPatch(T entity, JsonElement patch, AppUser actor)
    {
        foreach (var field in patch.EnumerateObject())
        {
            var property = typeof(T).GetProperties(BindingFlags.Public | BindingFlags.Instance)
                .FirstOrDefault(x => string.Equals(x.Name, field.Name, StringComparison.OrdinalIgnoreCase));
            if (property is null || !property.CanWrite) throw new InvalidOperationException($"Unknown field '{field.Name}'.");
            if (property.Name.Equals("Id", StringComparison.OrdinalIgnoreCase) || property.Name is "PasswordSalt" or "PasswordHash" or "CreatedAt" or "JoinedAt")
                throw new InvalidOperationException($"Field '{field.Name}' cannot be changed directly.");
            if (entity is AppUser && Role == "zone-admin" && property.Name is not ("Name" or "Email" or "Phone" or "Status")) throw new InvalidOperationException("Zone admins may only edit customer contact details and account status.");
            if (entity is AppUser && Role == "end-user" && property.Name is not ("Name" or "Email" or "Phone" or "EmailNotifications" or "SmsNotifications")) throw new InvalidOperationException("You may only update your profile and notification preferences.");
            if (entity is Meter && Role == "zone-admin" && property.Name is not ("OwnerId" or "OwnerName" or "Address" or "TariffCategory" or "Status")) throw new InvalidOperationException("Zone admins may only update meter assignment, service address, tariff and status.");
            if (entity is Alert && property.Name != "Status") throw new InvalidOperationException("Only alert status can be changed.");
            if (entity is AppNotification && property.Name != "Read") throw new InvalidOperationException("Only notification read status can be changed.");
            var value = field.Value.Deserialize(property.PropertyType, JsonOptions);
            property.SetValue(entity, value);
        }
    }

    private async Task PrepareCreate(T entity, AppUser actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(GetProperty(entity, "Id") as string)) SetProperty(entity, "Id", $"{typeof(T).Name.ToLowerInvariant()}-{Guid.NewGuid():N}");
        if (entity is AppUser account)
        {
            if (account.Role is not ("enterprise" or "zone-admin" or "end-user")) throw new InvalidOperationException("Choose a valid account role.");
            account.Email = account.Email.Trim().ToLowerInvariant();
            if (!System.Text.RegularExpressions.Regex.IsMatch(account.Email, @"^\S+@\S+\.\S+$")) throw new InvalidOperationException("Enter a valid email address.");
            if (await Db.Users.AnyAsync(x => x.Email.ToLower() == account.Email, ct)) throw new InvalidOperationException("An account already uses that email address.");
            if (Role == "zone-admin") { account.Role = "end-user"; account.ZoneId = ZoneId; }
            if (account.Role is not ("enterprise" or "zone-admin" or "end-user")) throw new InvalidOperationException("Choose a valid account role.");
            if (account.Role != "enterprise" && (string.IsNullOrWhiteSpace(account.ZoneId) || !await Db.Zones.AnyAsync(x => x.Id == account.ZoneId && x.Status == "Active", ct))) throw new InvalidOperationException("Choose an active service zone for this account.");
            account.Status = "Active"; account.CreatedAt = DateTime.UtcNow; account.JoinedAt = DateOnly.FromDateTime(DateTime.UtcNow); account.DeactivatedAt = null;
            account.EmailNotifications = true; account.SmsNotifications = false; account.MeterCount = account.Role == "end-user" ? 0 : null;
            if (account.Role == "zone-admin" && account.ZoneId is not null)
            {
                var zone = await Db.Zones.SingleOrDefaultAsync(x => x.Id == account.ZoneId, ct) ?? throw new InvalidOperationException("The selected zone does not exist.");
                var previous = await Db.Users.SingleOrDefaultAsync(x => x.Id == zone.AdminId, ct);
                if (previous is not null && previous.Id != account.Id && previous.ZoneId == zone.Id) previous.ZoneId = null;
                zone.AdminId = account.Id; zone.AdminName = account.Name;
            }
            var temporaryPassword = MakeTemporaryPassword();
            AuthController.SetPassword(account, temporaryPassword);
            var loginLink = "http://localhost:5173/login";
            Db.Mails.Add(new MailRecord { Id = $"mail-{Guid.NewGuid():N}", To = account.Email, Subject = "Your MDMS account credentials", Body = $"Hello {account.Name}, your MDMS account is ready. Sign in with {account.Email} and this temporary password: {temporaryPassword}.", Link = loginLink, CreatedAt = DateTime.UtcNow });
        }
        else if (entity is Meter meter)
        {
            var zone = await Db.Zones.SingleOrDefaultAsync(x => x.Id == (Role == "zone-admin" ? ZoneId : meter.ZoneId) && x.Status == "Active", ct) ?? throw new InvalidOperationException("Select an active zone.");
            if (Role == "zone-admin") meter.ZoneId = zone.Id;
            var owner = await Db.Users.SingleOrDefaultAsync(x => x.Id == meter.OwnerId && x.Role == "end-user" && x.ZoneId == zone.Id && x.Status == "Active", ct) ?? throw new InvalidOperationException("Select an active customer in this zone.");
            meter.OwnerName = owner.Name; meter.ZoneName = zone.Name; meter.Status = "Active";
        }
        else if (entity is Zone zone)
        {
            if (string.IsNullOrWhiteSpace(zone.Name) || !System.Text.RegularExpressions.Regex.IsMatch(zone.Pincode, @"^\d{6}$") || zone.Latitude is < -90 or > 90 || zone.Longitude is < -180 or > 180) throw new InvalidOperationException("Provide a zone name, valid six-digit pincode and map coordinates.");
            var admin = await Db.Users.SingleOrDefaultAsync(x => x.Id == zone.AdminId && x.Role == "zone-admin" && x.Status == "Active", ct) ?? throw new InvalidOperationException("Select an active zone administrator.");
            zone.AdminName = admin.Name; zone.MeterCount = 0; zone.Status = "Active"; admin.ZoneId = zone.Id;
        }
        else if (entity is ZoneSettings settings)
        {
            if (Role != "enterprise" && settings.ZoneId != ZoneId) throw new UnauthorizedAccessException();
            if (!await Db.Zones.AnyAsync(x => x.Id == settings.ZoneId, ct)) throw new InvalidOperationException("The service zone does not exist.");
        }
    }

    private async Task PrepareUpdate(T entity, AppUser actor, string? previousStatus, string? previousOwnerId, string? previousZoneId, string? previousAdminId, CancellationToken ct)
    {
        if (entity is AppUser account)
        {
            if (account.Status is not ("Active" or "Deactivated")) throw new InvalidOperationException("Choose an allowed account status.");
            if (account.Role is not ("enterprise" or "zone-admin" or "end-user")) throw new InvalidOperationException("Choose a valid account role.");
            account.Email = account.Email.Trim().ToLowerInvariant();
            if (!System.Text.RegularExpressions.Regex.IsMatch(account.Email, @"^\S+@\S+\.\S+$")) throw new InvalidOperationException("Enter a valid email address.");
            if (await Db.Users.AnyAsync(x => x.Id != account.Id && x.Email.ToLower() == account.Email, ct)) throw new InvalidOperationException("An account already uses that email address.");
            if (Role == "enterprise")
            {
                if (account.Role != "enterprise" && (account.ZoneId is null || !await Db.Zones.AnyAsync(x => x.Id == account.ZoneId, ct))) throw new InvalidOperationException("Select a valid zone for this account.");
                if (account.Role == "enterprise") account.ZoneId = null;
                if (account.Role == "zone-admin" && account.ZoneId is not null)
                {
                    var zone = await Db.Zones.SingleAsync(x => x.Id == account.ZoneId, ct);
                    if (previousZoneId is not null && previousZoneId != account.ZoneId && previousAdminId == account.Id)
                    {
                        var oldZone = await Db.Zones.SingleAsync(x => x.Id == previousZoneId, ct); oldZone.AdminId = ""; oldZone.AdminName = "";
                    }
                    zone.AdminId = account.Id; zone.AdminName = account.Name;
                }
            }
            account.DeactivatedAt = account.Status == "Deactivated" ? account.DeactivatedAt ?? DateTime.UtcNow : null;
            var meters = await Db.Meters.Where(x => x.OwnerId == account.Id).ToListAsync(ct);
            foreach (var meter in meters) meter.OwnerName = account.Name;
        }
        else if (entity is Meter meterEntity)
        {
            if (meterEntity.Status is not ("Active" or "Deactivated")) throw new InvalidOperationException("Choose an allowed meter status.");
            if (Role == "zone-admin") meterEntity.ZoneId = ZoneId!;
            var zone = await Db.Zones.SingleOrDefaultAsync(x => x.Id == meterEntity.ZoneId && x.Status == "Active", ct) ?? throw new InvalidOperationException("Select an active zone.");
            var owner = await Db.Users.SingleOrDefaultAsync(x => x.Id == meterEntity.OwnerId && x.Role == "end-user" && x.ZoneId == zone.Id, ct) ?? throw new InvalidOperationException("Select a customer assigned to this zone.");
            meterEntity.OwnerName = owner.Name; meterEntity.ZoneName = zone.Name;
            await RefreshMeterCounts(meterEntity.Id, previousOwnerId, previousZoneId, meterEntity.OwnerId, meterEntity.ZoneId, ct);
        }
        else if (entity is Zone zone)
        {
            if (zone.Status is not ("Active" or "Deactivated") || zone.Latitude is < -90 or > 90 || zone.Longitude is < -180 or > 180 || !System.Text.RegularExpressions.Regex.IsMatch(zone.Pincode, @"^\d{6}$")) throw new InvalidOperationException("Provide a valid status, pincode and map coordinates.");
            var admin = await Db.Users.SingleOrDefaultAsync(x => x.Id == zone.AdminId && x.Role == "zone-admin" && x.Status == "Active", ct) ?? throw new InvalidOperationException("Select an active zone administrator.");
            zone.AdminName = admin.Name; admin.ZoneId = zone.Id;
            var meters = await Db.Meters.Where(x => x.ZoneId == zone.Id).ToListAsync(ct);
            foreach (var meter in meters) meter.ZoneName = zone.Name;
            if (previousStatus == "Active" && zone.Status == "Deactivated")
            {
                var users = await Db.Users.Where(x => x.ZoneId == zone.Id && x.Status == "Active").ToListAsync(ct);
                foreach (var user in users) { user.Status = "Deactivated"; user.DeactivatedAt = DateTime.UtcNow; }
                foreach (var meter in meters) meter.Status = "Deactivated";
            }
        }
        else if (entity is ZoneSettings settings)
        {
            if (Role != "enterprise" && settings.ZoneId != ZoneId) throw new UnauthorizedAccessException();
            if (settings.HighConsumption <= settings.LowConsumption || settings.LowConsumption <= 0 || settings.AbnormalFrequencyHours <= 0 || settings.InactiveMeterDays <= 0) throw new InvalidOperationException("Alert thresholds must be positive, with high consumption above low consumption.");
        }
        else if (entity is Alert alert && alert.Status is not ("Open" or "Resolved")) throw new InvalidOperationException("Choose an allowed alert status.");
        else if (entity is EnterpriseSettings && Role != "enterprise") throw new UnauthorizedAccessException();
    }

    private async Task RefreshMeterCounts(string meterId, string? previousOwnerId, string? previousZoneId, string? ownerId, string? zoneId, CancellationToken ct)
    {
        foreach (var id in new[] { previousOwnerId, ownerId }.Where(x => !string.IsNullOrWhiteSpace(x)).Distinct())
        {
            var user = await Db.Users.SingleOrDefaultAsync(x => x.Id == id, ct);
            if (user is not null) user.MeterCount = await Db.Meters.CountAsync(x => x.OwnerId == id && x.Id != meterId, ct) + (ownerId == id ? 1 : 0);
        }
        foreach (var id in new[] { previousZoneId, zoneId }.Where(x => !string.IsNullOrWhiteSpace(x)).Distinct())
        {
            var zone = await Db.Zones.SingleOrDefaultAsync(x => x.Id == id, ct);
            if (zone is not null) zone.MeterCount = await Db.Meters.CountAsync(x => x.ZoneId == id && x.Id != meterId, ct) + (zoneId == id ? 1 : 0);
        }
    }

    private static object? GetProperty(object entity, string name) => entity.GetType().GetProperty(name)?.GetValue(entity);
    private static void SetProperty(object entity, string name, object? value) => entity.GetType().GetProperty(name)?.SetValue(entity, value);
    private void AddAudit(AppUser actor, string action, string resource) => Db.AuditLogs.Add(new AuditLog
    {
        Id = $"audit-{Guid.NewGuid():N}", Timestamp = DateTime.UtcNow, UserId = actor.Id, UserName = actor.Name,
        Action = action, Resource = resource, Status = "Success",
    });
    private static string ResourceName() => typeof(T).Name switch { "AppUser" => "User", "MeterReading" => "Reading", "AppNotification" => "Notification", _ => typeof(T).Name };
    private static bool IsUniqueOrForeignKey(DbUpdateException exception) => exception.InnerException?.Message.Contains("duplicate", StringComparison.OrdinalIgnoreCase) == true || exception.InnerException?.Message.Contains("foreign key", StringComparison.OrdinalIgnoreCase) == true;
    private static string MakeTemporaryPassword() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(12)).Replace("=", "").Replace("+", "A").Replace("/", "B") + "Aa7!";
}
