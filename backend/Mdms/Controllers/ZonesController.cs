using System.Text.RegularExpressions;
using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record ZoneInput(
    string? Name, string? Location, string? Pincode, string? Description, double? Latitude, double? Longitude,
    string? AdminName, string? AdminEmail, string? AdminPhone);

[Route("zones")]
public partial class ZonesController(AppDbContext db, AuditService audit, IEmailSender mail, IConfiguration config)
    : ResourceController<Zone>(db)
{
    protected override IQueryable<Zone> Scope(IQueryable<Zone> q, CurrentUser me) => me.Role switch
    {
        Roles.Enterprise => q,
        Roles.ZoneAdmin or Roles.EndUser => q.Where(z => z.Id == me.ZoneKey),
        _ => q.Where(_ => false),
    };

    // POST /zones  { name, location, pincode, description, latitude, longitude, adminName, adminEmail, adminPhone }
    [HttpPost]
    [Authorize(Roles = Roles.Enterprise)]
    public async Task<IActionResult> Create(ZoneInput input)
    {
        var errors = await ValidateAsync(input, excludeId: null, withAdmin: true);
        var name = input.Name?.Trim() ?? "";
        var zoneId = "zone-" + Slug(name);
        if (!errors.ContainsKey("name") && await Db.Zones.AnyAsync(z => z.Id == zoneId))
            errors["name"] = "A zone with a very similar name already exists.";
        if (errors.Count > 0) return Invalid(errors);

        var adminId = await NextAdminIdAsync(Slug(name));
        var password = Credentials.NewPassword();
        var admin = new AppUser
        {
            Id = adminId,
            Name = input.AdminName!.Trim(),
            Email = input.AdminEmail!.Trim().ToLowerInvariant(),
            Phone = input.AdminPhone!.Trim(),
            Role = Roles.ZoneAdmin,
            ZoneId = zoneId,
            Status = "Active",
            JoinedAt = DateOnly.FromDateTime(DateTime.UtcNow),
            CreatedAt = DateTime.UtcNow,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
        };
        var zone = new Zone
        {
            Id = zoneId,
            Name = name,
            Location = input.Location!.Trim(),
            Pincode = input.Pincode!.Trim(),
            Description = input.Description!.Trim(),
            Latitude = input.Latitude,
            Longitude = input.Longitude,
            AdminId = admin.Id,
            AdminName = admin.Name,
            Status = "Active",
            MeterCount = 0,
        };
        Db.Zones.Add(zone);
        Db.Users.Add(admin);
        audit.Record(User, "Zone created", Label(zone));
        audit.Record(User, "Zone admin created", $"{admin.Name} ({admin.Id})");
        await Db.SaveChangesAsync();

        var loginUrl = (config["App:FrontendUrl"] ?? "http://localhost:5173") + "/login";
        var sent = await mail.SendAsync(admin.Email, "Your MDMS account", Credentials.WelcomeBody(admin.Name, admin.Email, password, loginUrl));
        audit.Record(User, "Credentials email sent", $"{admin.Name} ({admin.Id})", sent ? "Success" : "Failed");
        await Db.SaveChangesAsync();

        return Created($"/zones/{zone.Id}", new { zone.Id, zone.Name, adminEmail = admin.Email, emailSent = sent });
    }

    // PUT /zones/zone-udupi   (the admin is not changed here)
    [HttpPut("{id}")]
    [Authorize(Roles = Roles.Enterprise)]
    public async Task<IActionResult> Update(string id, ZoneInput input)
    {
        var zone = await Db.Zones.FindAsync(id);
        if (zone is null) return NotFound();

        var errors = await ValidateAsync(input, excludeId: zone.Id, withAdmin: false);
        if (errors.Count > 0) return Invalid(errors);

        // var newName = input.Name!.Trim();
        // if (newName != zone.Name)
        // {
        //     // Meters and alerts keep a copy of the zone name.
        //     foreach (var meter in await Db.Meters.Where(m => m.ZoneId == zone.Id).ToListAsync()) meter.ZoneName = newName;
        //     foreach (var alert in await Db.Alerts.Where(a => a.ZoneId == zone.Id).ToListAsync()) alert.ZoneName = newName;
        // }
        var oldName = zone.Name;
        var newName = input.Name!.Trim();
        if (newName != oldName)
        {
            // Meters, alerts and chart rows keep a copy of the zone name.
            foreach (var meter in await Db.Meters.Where(m => m.ZoneId == zone.Id).ToListAsync()) meter.ZoneName = newName;
            foreach (var alert in await Db.Alerts.Where(a => a.ZoneId == zone.Id).ToListAsync()) alert.ZoneName = newName;
            // foreach (var point in await Db.ChartSeries.Where(c => c.ZoneName == oldName).ToListAsync()) point.ZoneName = newName;
                        foreach (var point in await Db.ChartSeries.Where(c => c.ZoneName == oldName || (c.Scope == "enterprise" && c.Period == oldName)).ToListAsync())
            {
                if (point.ZoneName == oldName) point.ZoneName = newName;
                if (point.Scope == "enterprise" && point.Period == oldName) point.Period = newName;
            }
        }
        zone.Name = newName;
        zone.Location = input.Location!.Trim();
        zone.Pincode = input.Pincode!.Trim();
        zone.Description = input.Description!.Trim();
        zone.Latitude = input.Latitude;
        zone.Longitude = input.Longitude;

        audit.Record(User, "Zone updated", Label(zone));
        await Db.SaveChangesAsync();
        return Ok(zone);
    }

    [HttpPost("{id}/deactivate")]
    [Authorize(Roles = Roles.Enterprise)]
    public Task<IActionResult> Deactivate(string id) => SetStatusAsync(id, activate: false);

    [HttpPost("{id}/activate")]
    [Authorize(Roles = Roles.Enterprise)]
    public Task<IActionResult> Activate(string id) => SetStatusAsync(id, activate: true);

    private async Task<IActionResult> SetStatusAsync(string id, bool activate)
    {
        var zone = await Db.Zones.FindAsync(id);
        if (zone is null) return NotFound();

        if (IsActive(zone.Status) == activate)
            return Conflict(new { code = "NO_CHANGE", message = activate ? "This zone is already active." : "This zone is already deactivated." });

        var affected = 0;
        await using var tx = await Db.Database.BeginTransactionAsync();

        if (activate)
        {
            zone.Status = "Active";
            audit.Record(User, "Zone activated", Label(zone));
        }
        else
        {
            zone.Status = "Deactivated";
            var meters = await Db.Meters.Where(m => m.ZoneId == zone.Id && m.Status == "Active").ToListAsync();
            foreach (var meter in meters) meter.Status = "Deactivated";
            affected = meters.Count;

            // Every meter of the zone is now inactive, so every counter in it is zero.
            zone.MeterCount = 0;
            foreach (var customer in await Db.Users.Where(u => u.ZoneId == zone.Id && u.Role == Roles.EndUser).ToListAsync())
                customer.MeterCount = 0;

            audit.Record(User, affected > 0 ? $"Zone deactivated ({affected} meters deactivated)" : "Zone deactivated", Label(zone));
        }
        await Db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(new { zone.Id, zone.Status, metersDeactivated = affected });
    }

    /* ---------------- helpers ---------------- */

    private static bool IsActive(string status) => status.Equals("Active", StringComparison.OrdinalIgnoreCase);
    private static string Label(Zone zone) => $"{zone.Name} ({zone.Id})";
    private static string Slug(string name) => NonAlphanumeric().Replace(name.Trim().ToLowerInvariant(), "-").Trim('-');

    private IActionResult Invalid(Dictionary<string, string> errors) =>
        BadRequest(new { code = "VALIDATION", message = "Please correct the highlighted fields.", errors });

    // admin-mangalore, then admin-mangalore-2 ... if that id is taken
    private async Task<string> NextAdminIdAsync(string slug)
    {
        var id = $"admin-{slug}";
        for (var n = 2; await Db.Users.AnyAsync(u => u.Id == id); n++) id = $"admin-{slug}-{n}";
        return id;
    }

    private async Task<Dictionary<string, string>> ValidateAsync(ZoneInput input, string? excludeId, bool withAdmin)
    {
        var errors = new Dictionary<string, string>();
        var name = input.Name?.Trim() ?? "";

        if (name.Length < 2) errors["name"] = "Enter the zone name (at least 2 characters).";
        else if (name.Length > 60) errors["name"] = "Zone name must be 60 characters or fewer.";
        else if (Slug(name).Length == 0) errors["name"] = "Zone name must contain letters or numbers.";
        else if (await Db.Zones.AnyAsync(z => z.Name.ToLower() == name.ToLower() && z.Id != excludeId))
            errors["name"] = "A zone with this name already exists.";

        var location = input.Location?.Trim() ?? "";
        if (location.Length == 0) errors["location"] = "Location is required.";
        else if (location.Length > 100) errors["location"] = "Location must be 100 characters or fewer.";

        if (!PincodePattern().IsMatch(input.Pincode?.Trim() ?? "")) errors["pincode"] = "Enter a valid six-digit pincode.";

        var description = input.Description?.Trim() ?? "";
        if (description.Length == 0) errors["description"] = "Description is required.";
        else if (description.Length > 300) errors["description"] = "Description must be 300 characters or fewer.";

        if (input.Latitude is null) errors["latitude"] = "Latitude is required.";
        else if (input.Latitude is < -90 or > 90) errors["latitude"] = "Latitude must be between -90 and 90.";
        if (input.Longitude is null) errors["longitude"] = "Longitude is required.";
        else if (input.Longitude is < -180 or > 180) errors["longitude"] = "Longitude must be between -180 and 180.";

        if (withAdmin)
        {
            var adminName = input.AdminName?.Trim() ?? "";
            var email = input.AdminEmail?.Trim().ToLowerInvariant() ?? "";
            var phone = input.AdminPhone?.Trim() ?? "";

            if (adminName.Length < 2) errors["adminName"] = "Enter the admin's full name (at least 2 characters).";
            else if (adminName.Length > 80) errors["adminName"] = "Name must be 80 characters or fewer.";

            if (email.Length == 0) errors["adminEmail"] = "Admin email address is required.";
            else if (email.Length > 120 || !EmailPattern().IsMatch(email)) errors["adminEmail"] = "Enter a valid email address.";
            else if (await Db.Users.AnyAsync(u => u.Email.ToLower() == email)) errors["adminEmail"] = "This email address is already in use.";

            if (phone.Length == 0) errors["adminPhone"] = "Admin phone number is required.";
            else if (!PhonePattern().IsMatch(phone)) errors["adminPhone"] = "Enter a valid phone number (10 to 15 digits).";
        }
        return errors;
    }

    [GeneratedRegex("[^a-z0-9]+")] private static partial Regex NonAlphanumeric();
    [GeneratedRegex(@"^\d{6}$")] private static partial Regex PincodePattern();
    [GeneratedRegex(@"^[^\s@]+@[^\s@]+\.[^\s@]+$")] private static partial Regex EmailPattern();
    [GeneratedRegex(@"^\+?[0-9 \-]{10,15}$")] private static partial Regex PhonePattern();
}