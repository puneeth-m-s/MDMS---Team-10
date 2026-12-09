using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Services;

public class AlertEngineService(AppDbContext db, NotificationDispatchService notifications)
{
    public async Task<int> EvaluateReadingAsync(Meter meter, double dayConsumption, ZoneSettings? settings)
    {
        if (settings is null) return 0;
        var created = 0;

        if (settings.HighConsumption > 0 && dayConsumption > settings.HighConsumption)
        {
            if (await CreateIfNewAsync(
                meter,
                "HighConsumption",
                "Critical",
                $"High consumption detected ({dayConsumption:0.0} kWh > {settings.HighConsumption:0.0} kWh)",
                settings))
            {
                created++;
            }
        }
        else if (settings.LowConsumption > 0 && dayConsumption < settings.LowConsumption)
        {
            if (await CreateIfNewAsync(
                meter,
                "LowConsumption",
                "Warning",
                $"Low consumption detected ({dayConsumption:0.0} kWh < {settings.LowConsumption:0.0} kWh)",
                settings))
            {
                created++;
            }
        }

        return created;
    }

    public async Task<int> EvaluateGapsAsync()
    {
        var now = DateTime.UtcNow;
        var meters = await db.Meters.Where(m => m.Status == "Active").ToListAsync();
        var settingsByZone = await db.ZoneSettings.AsNoTracking().ToDictionaryAsync(s => s.ZoneId);
        var created = 0;

        foreach (var meter in meters)
        {
            if (!settingsByZone.TryGetValue(meter.ZoneId, out var settings)) continue;

            var hoursSince = (now - meter.LastReadingAt).TotalHours;
            var daysSince = (now - meter.LastReadingAt).TotalDays;

            if (settings.InactiveMeterDays > 0 && daysSince >= settings.InactiveMeterDays)
            {
                if (await CreateIfNewAsync(
                    meter,
                    "InactiveMeter",
                    "Critical",
                    $"Inactive meter: no reading for {Math.Floor(daysSince)} days",
                    settings))
                {
                    created++;
                }
            }
            else if (settings.AbnormalFrequencyHours > 0 && hoursSince > settings.AbnormalFrequencyHours)
            {
                if (await CreateIfNewAsync(
                    meter,
                    "AbnormalFrequency",
                    "Warning",
                    $"Abnormal reading frequency: no reading for {Math.Floor(hoursSince)} hours",
                    settings))
                {
                    created++;
                }
            }
        }

        if (created > 0) await db.SaveChangesAsync();
        return created;
    }

    private async Task<bool> CreateIfNewAsync(
        Meter meter,
        string rule,
        string severity,
        string title,
        ZoneSettings settings)
    {
        var exists = await db.Alerts.AnyAsync(a => a.MeterId == meter.Id && a.Rule == rule && a.Status == "Open");
        if (exists) return false;

        db.Alerts.Add(new Alert
        {
            Id = "al-" + Guid.NewGuid().ToString("N")[..12],
            ZoneId = meter.ZoneId,
            ZoneName = meter.ZoneName,
            MeterId = meter.Id,
            Title = title,
            Severity = severity,
            Status = "Open",
            Rule = rule,
            CreatedAt = DateTime.UtcNow,
        });

        var owner = await db.Users.FirstOrDefaultAsync(u => u.Id == meter.OwnerId);
        if (owner is not null)
        {
            await notifications.NotifyUserAsync(
                owner,
                $"Meter {meter.Id}: {severity} alert",
                title,
                "Alert",
                settings);
        }

        if (severity == "Critical")
        {
            var zone = await db.Zones.AsNoTracking().FirstOrDefaultAsync(z => z.Id == meter.ZoneId);
            if (zone is not null && !string.IsNullOrWhiteSpace(zone.AdminId))
            {
                var admin = await db.Users.FirstOrDefaultAsync(u => u.Id == zone.AdminId);
                if (admin is not null && admin.Id != owner?.Id)
                {
                    await notifications.NotifyUserAsync(
                        admin,
                        $"Critical alert in {meter.ZoneName} ({meter.Id})",
                        title,
                        "Alert",
                        settings);
                }
            }
        }

        var enterpriseUsers = await db.Users
            .Where(u => u.Role == Roles.Enterprise && u.Status == "Active")
            .ToListAsync();
        foreach (var ent in enterpriseUsers)
        {
            if (ent.Id == owner?.Id) continue;
            await notifications.NotifyUserAsync(
                ent,
                $"{severity} alert in {meter.ZoneName} ({meter.Id})",
                title,
                "Alert",
                settings);
        }

        return true;
    }
}
