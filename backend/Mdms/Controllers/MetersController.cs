// using Mdms.Common;
// using Mdms.Data;
// using Mdms.Models;
// using Mdms.Services;
// using Microsoft.AspNetCore.Authorization;
// using Microsoft.AspNetCore.Mvc;
// using Microsoft.EntityFrameworkCore;

// namespace Mdms.Controllers;

// public record MeterInput(string? OwnerId, string? TariffCategory, string? Address, DateOnly? InstalledDate);
// public record BulkIdsInput(string[]? Ids);
// [Route("meters")]
// public record MeterImportRow(string? OwnerEmail, string? TariffCategory, string? Address, string? InstalledDate);
// public record MeterImportInput(List<MeterImportRow>? Rows);
// public class MetersController(AppDbContext db, AuditService audit) : ResourceController<Meter>(db)
// {
using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record MeterInput(string? OwnerId, string? TariffCategory, string? Address, DateOnly? InstalledDate);
public record BulkIdsInput(string[]? Ids);
public record MeterImportRow(string? OwnerEmail, string? TariffCategory, string? Address, string? InstalledDate);
public record MeterImportInput(List<MeterImportRow>? Rows);

[Route("meters")]
public class MetersController(AppDbContext db, AuditService audit) : ResourceController<Meter>(db)
{
    private const string Both = Roles.ZoneAdmin + "," + Roles.Enterprise;

    // Who can see which meters (used by GET and by every action below).
    protected override IQueryable<Meter> Scope(IQueryable<Meter> q, CurrentUser me)
    {
        var ids = VisibleMeterIds(me);
        return q.Where(m => ids.Contains(m.Id));
    }

    // POST /meters   { ownerId, tariffCategory, address, installedDate? }
    [HttpPost]
    [Authorize(Roles = Roles.ZoneAdmin)]
    public async Task<IActionResult> Create(MeterInput input)
    {
        var zone = Me.ZoneId is null ? null : await Db.Zones.FindAsync(Me.ZoneId);
        if (zone is null) return Forbid();

        var (errors, owner) = await ValidateAsync(input, zone.Id);
        if (!IsActive(zone.Status)) errors["zone"] = "Your zone is deactivated, so meters cannot be added.";
        if (errors.Count > 0) return Invalid(errors);

        var meter = new Meter
        {
            Id = await NextMeterIdAsync(owner!.Id),
            OwnerId = owner.Id,
            OwnerName = owner.Name,
            ZoneId = zone.Id,
            ZoneName = zone.Name,
            Status = "Active",
            LastReading = 0,
            LastReadingAt = DateTime.UtcNow,
            InstalledDate = input.InstalledDate ?? Today(),
            TariffCategory = input.TariffCategory!.Trim(),
            Address = input.Address!.Trim(),
        };
        Db.Meters.Add(meter);
        audit.Record(User, "Meter created", meter.Id);
        await SaveWithCountsAsync(zone.Id, owner.Id);
        return Created($"/meters/{meter.Id}", meter);
    }

    // PUT /meters/MW-0001-1   { ownerId, tariffCategory, address, installedDate? }
    [HttpPut("{id}")]
    [Authorize(Roles = Both)]
    public async Task<IActionResult> Update(string id, MeterInput input)
    {
        var meter = await Scope(Db.Meters, Me).FirstOrDefaultAsync(m => m.Id == id);
        if (meter is null) return NotFound();

        var (errors, owner) = await ValidateAsync(input, meter.ZoneId);
        if (errors.Count > 0) return Invalid(errors);

        var previousOwner = meter.OwnerId;
        meter.OwnerId = owner!.Id;
        meter.OwnerName = owner.Name;
        meter.TariffCategory = input.TariffCategory!.Trim();
        meter.Address = input.Address!.Trim();
        if (input.InstalledDate is { } date) meter.InstalledDate = date;

        audit.Record(User, "Meter updated", meter.Id);
        await SaveWithCountsAsync(meter.ZoneId, previousOwner, meter.OwnerId);
        return Ok(meter);
    }

    [HttpPost("{id}/deactivate")]
    [Authorize(Roles = Both)]
    public Task<IActionResult> Deactivate(string id) => SetStatusAsync(id, activate: false);

    [HttpPost("{id}/activate")]
    [Authorize(Roles = Both)]
    public Task<IActionResult> Activate(string id) => SetStatusAsync(id, activate: true);
    // POST /meters/bulk-deactivate   { ids: ["MW-0001-1", "MW-0002-1"] }
    [HttpPost("bulk-deactivate")]
    [Authorize(Roles = Roles.ZoneAdmin)]
    public async Task<IActionResult> BulkDeactivate(BulkIdsInput input)
    {
        
        var ids = (input.Ids ?? []).Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        if (ids.Count == 0)
            return BadRequest(new { code = "VALIDATION", message = "Select at least one meter.", errors = new Dictionary<string, string> { ["ids"] = "Select at least one meter." } });
        if (ids.Count > 200)
            return BadRequest(new { code = "VALIDATION", message = "Select 200 meters or fewer at a time.", errors = new Dictionary<string, string> { ["ids"] = "Select 200 meters or fewer at a time." } });

        // Scope() means other zones' meters are simply "not found", never changed.
        var meters = await Scope(Db.Meters, Me).Where(m => ids.Contains(m.Id)).ToListAsync();
        var active = meters.Where(m => IsActive(m.Status)).ToList();

        foreach (var meter in active)
        {
            meter.Status = "Deactivated";
            audit.Record(User, "Meter deactivated", meter.Id);
        }
        if (active.Count > 0)
            await SaveWithCountsAsync(Me.ZoneId!, active.Select(m => m.OwnerId).ToArray());

        return Ok(new
        {
            requested = ids.Count,
            deactivated = active.Count,
            alreadyDeactivated = meters.Count - active.Count,
            notFound = ids.Count - meters.Count,
        });
    }

        private sealed record CheckedRow(int Row, Dictionary<string, string> Errors, AppUser? Owner, MeterInput Input);

    // POST /meters/import/validate   { rows: [{ ownerEmail, tariffCategory, address, installedDate }] }
    [HttpPost("import/validate")]
    [Authorize(Roles = Roles.ZoneAdmin)]
    public async Task<IActionResult> ImportValidate(MeterImportInput input)
    {
        var zone = Me.ZoneId is null ? null : await Db.Zones.FindAsync(Me.ZoneId);
        if (zone is null) return Forbid();

        var (rows, problem) = await CheckImportAsync(input, zone);
        if (problem is not null) return BadRequest(new { code = "VALIDATION", message = problem });

        return Ok(new
        {
            total = rows.Count,
            valid = rows.Count(r => r.Errors.Count == 0),
            invalid = rows.Count(r => r.Errors.Count > 0),
            rows = rows.Select(r => new { row = r.Row, ok = r.Errors.Count == 0, errors = r.Errors }),
        });
    }

    // POST /meters/import   (same body). Checks again, then creates only the valid rows.
    [HttpPost("import")]
    [Authorize(Roles = Roles.ZoneAdmin)]
    public async Task<IActionResult> Import(MeterImportInput input)
    {
        var zone = Me.ZoneId is null ? null : await Db.Zones.FindAsync(Me.ZoneId);
        if (zone is null) return Forbid();

        var (rows, problem) = await CheckImportAsync(input, zone);
        if (problem is not null) return BadRequest(new { code = "VALIDATION", message = problem });

        var valid = rows.Where(r => r.Errors.Count == 0).ToList();
        if (valid.Count == 0) return BadRequest(new { code = "VALIDATION", message = "There are no valid rows to import." });

        await using var tx = await Db.Database.BeginTransactionAsync();
        var ownerIds = new HashSet<string>();
        foreach (var row in valid)
        {
            var owner = row.Owner!;
            var meter = new Meter
            {
                Id = await NextMeterIdAsync(owner.Id),   // saved one by one so the next id sees the previous one
                OwnerId = owner.Id,
                OwnerName = owner.Name,
                ZoneId = zone.Id,
                ZoneName = zone.Name,
                Status = "Active",
                LastReading = 0,
                LastReadingAt = DateTime.UtcNow,
                InstalledDate = row.Input.InstalledDate ?? Today(),
                TariffCategory = row.Input.TariffCategory!,
                Address = row.Input.Address!.Trim(),
            };
            Db.Meters.Add(meter);
            audit.Record(User, "Meter created", meter.Id);
            await Db.SaveChangesAsync();
            ownerIds.Add(owner.Id);
        }

        audit.Record(User, "Meters imported from CSV", $"{valid.Count} meters");
        zone.MeterCount = await Db.Meters.CountAsync(m => m.ZoneId == zone.Id && m.Status == "Active");
        foreach (var ownerId in ownerIds)
        {
            var owner = await Db.Users.FindAsync(ownerId);
            if (owner is not null)
                owner.MeterCount = await Db.Meters.CountAsync(m => m.OwnerId == ownerId && m.Status == "Active");
        }
        await Db.SaveChangesAsync();
        await tx.CommitAsync();

        return Ok(new { created = valid.Count, skipped = rows.Count - valid.Count });
    }

    private async Task<(List<CheckedRow> Rows, string? Problem)> CheckImportAsync(MeterImportInput input, Zone zone)
    {
        var rows = input.Rows ?? [];
        if (rows.Count == 0) return ([], "The file has no data rows.");
        if (rows.Count > 500) return ([], "Import 500 rows or fewer at a time.");
        if (!IsActive(zone.Status)) return ([], "Your zone is deactivated, so meters cannot be added.");

        var customers = await Db.Users.Where(u => u.ZoneId == zone.Id && u.Role == Roles.EndUser).ToListAsync();
        var byEmail = customers.GroupBy(c => c.Email.ToLowerInvariant()).ToDictionary(g => g.Key, g => g.First());
        var tariffs = new[] { "Domestic", "Commercial" };

        var results = new List<CheckedRow>();
        for (var i = 0; i < rows.Count; i++)
        {
            var row = rows[i];
            var errors = new Dictionary<string, string>();

            var email = (row.OwnerEmail ?? "").Trim().ToLowerInvariant();
            AppUser? owner = null;
            if (email.Length == 0) errors["ownerEmail"] = "Owner email is required.";
            else if (!byEmail.TryGetValue(email, out owner)) errors["ownerEmail"] = "No customer with this email in your zone.";

            var tariffText = (row.TariffCategory ?? "").Trim();
            var tariff = tariffs.FirstOrDefault(t => t.Equals(tariffText, StringComparison.OrdinalIgnoreCase));
            if (tariffText.Length > 0 && tariff is null) errors["tariffCategory"] = "Use Domestic or Commercial.";

            DateOnly? installed = null;
            if (!string.IsNullOrWhiteSpace(row.InstalledDate))
            {
                if (DateOnly.TryParseExact(row.InstalledDate.Trim(), "yyyy-MM-dd", out var parsed)) installed = parsed;
                else errors["installedDate"] = "Use the format YYYY-MM-DD.";
            }

            var meterInput = new MeterInput(owner?.Id, tariff ?? tariffText, row.Address, installed);
            var (fieldErrors, _) = await ValidateAsync(meterInput, zone.Id);   // the same rules as the Add meter form
            foreach (var (key, message) in fieldErrors)
            {
                var field = key == "ownerId" ? "ownerEmail" : key;
                errors.TryAdd(field, message);
            }
            results.Add(new CheckedRow(i + 1, errors, owner, meterInput));
        }
        return (results, null);
    }
    private async Task<IActionResult> SetStatusAsync(string id, bool activate)
    {
        var meter = await Scope(Db.Meters, Me).FirstOrDefaultAsync(m => m.Id == id);
        if (meter is null) return NotFound();

        if (IsActive(meter.Status) == activate)
            return Conflict(new { code = "NO_CHANGE", message = activate ? "This meter is already active." : "This meter is already deactivated." });

        if (activate)
        {
            var owner = await Db.Users.FindAsync(meter.OwnerId);
            if (owner is null || !IsActive(owner.Status))
                return BadRequest(new { code = "OWNER_INACTIVE", message = "Activate the meter's owner first." });
        }

        meter.Status = activate ? "Active" : "Deactivated";
        audit.Record(User, activate ? "Meter activated" : "Meter deactivated", meter.Id);
        await SaveWithCountsAsync(meter.ZoneId, meter.OwnerId);
            var zone = await Db.Zones.FindAsync(meter.ZoneId);
            if (zone is null || !IsActive(zone.Status))
                return BadRequest(new { code = "ZONE_INACTIVE", message = "This meter's zone is deactivated." });
        return Ok(meter);
    }

    /* ---------------- helpers ---------------- */

    private static bool IsActive(string status) => status.Equals("Active", StringComparison.OrdinalIgnoreCase);
    private static DateOnly Today() => DateOnly.FromDateTime(DateTime.UtcNow);

    private IActionResult Invalid(Dictionary<string, string> errors) =>
        BadRequest(new { code = "VALIDATION", message = "Please correct the highlighted fields.", errors });

    // Shared by add and edit. The owner must be an active customer of the given zone.
    private async Task<(Dictionary<string, string> Errors, AppUser? Owner)> ValidateAsync(MeterInput input, string zoneId)
    {
        var errors = new Dictionary<string, string>();
        var tariff = input.TariffCategory?.Trim() ?? "";
        var address = input.Address?.Trim() ?? "";

        if (tariff.Length == 0) errors["tariffCategory"] = "Choose a tariff category.";
        else if (tariff.Length > 40) errors["tariffCategory"] = "Tariff category is too long.";

        if (address.Length < 5) errors["address"] = "Enter the meter address (at least 5 characters).";
        else if (address.Length > 200) errors["address"] = "Address must be 200 characters or fewer.";

        if (input.InstalledDate is { } date && date > Today())
            errors["installedDate"] = "Installed date cannot be in the future.";

        AppUser? owner = null;
        if (string.IsNullOrWhiteSpace(input.OwnerId))
        {
            errors["ownerId"] = "Choose the meter owner.";
        }
        else
        {
            owner = await Db.Users.FirstOrDefaultAsync(u => u.Id == input.OwnerId);
            if (owner is null || owner.Role != Roles.EndUser || owner.ZoneId != zoneId)
                errors["ownerId"] = "The owner must be a customer of this zone.";
            else if (!IsActive(owner.Status))
                errors["ownerId"] = "This customer is deactivated.";
        }
        return (errors, owner);
    }

    // customer-001 -> MW-0001-1, then -2, -3 ... for the same customer.
    private async Task<string> NextMeterIdAsync(string ownerId)
    {
        var digits = new string(ownerId.Where(char.IsDigit).ToArray());
        var part = digits.Length > 0 ? digits.PadLeft(4, '0') : "0000";
        for (var n = 1; ; n++)
        {
            var id = $"MW-{part}-{n}";
            if (!await Db.Meters.AnyAsync(m => m.Id == id)) return id;
        }
    }

    // Saves the change, then refreshes the stored "active meters" counts, all in one transaction.
    private async Task SaveWithCountsAsync(string zoneId, params string[] ownerIds)
    {
        await using var tx = await Db.Database.BeginTransactionAsync();
        await Db.SaveChangesAsync();

        var zone = await Db.Zones.FindAsync(zoneId);
        if (zone is not null)
            zone.MeterCount = await Db.Meters.CountAsync(m => m.ZoneId == zoneId && m.Status == "Active");

        foreach (var ownerId in ownerIds.Distinct())
        {
            var owner = await Db.Users.FindAsync(ownerId);
            if (owner is not null)
                owner.MeterCount = await Db.Meters.CountAsync(m => m.OwnerId == ownerId && m.Status == "Active");
        }

        await Db.SaveChangesAsync();
        await tx.CommitAsync();
    }
}