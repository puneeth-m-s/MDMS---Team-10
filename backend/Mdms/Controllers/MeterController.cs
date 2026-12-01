using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record MeterInput(string? OwnerId, string? TariffCategory, string? Address, DateOnly? InstalledDate);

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