using Mdms.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

[ApiController]
[Authorize(Roles = "zone-admin,enterprise")]
[Route("stats")]
public class ConsumptionStatsController(AppDbContext db) : ControllerBase
{
    // GET /stats/consumption?granularity=hour|day&zoneId=...
    // hour: total kWh per hour for the last 15 days. day: total kWh per day for the last 366 days.
    [HttpGet("consumption")]
    public async Task<IActionResult> Get([FromQuery] string granularity = "hour", [FromQuery] string? zoneId = null)
    {
        // The zone is taken from the login token for zone admins, never from the query string.
        if (User.IsInRole("zone-admin"))
        {
            zoneId = User.FindFirst("zoneId")?.Value;
            if (string.IsNullOrEmpty(zoneId)) return Forbid();
        }

        var meterIds = db.Meters
            .Where(m => string.IsNullOrEmpty(zoneId) || m.ZoneId == zoneId)
            .Select(m => m.Id);

        if (granularity == "day")
        {
            var since = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(-366);
            var days = await db.Readings
                .Where(r => r.Date >= since && meterIds.Contains(r.MeterId))
                .GroupBy(r => r.Date)
                .Select(g => new { Date = g.Key, Total = g.Sum(x => x.Difference) })
                .OrderBy(x => x.Date)
                .ToListAsync();
            return Ok(days.Select(d => new { timestamp = $"{d.Date:yyyy-MM-dd}T00:00:00Z", consumption = Math.Round(d.Total, 2) }));
        }

        if (granularity != "hour") return BadRequest(new { code = "VALIDATION", message = "granularity must be hour or day." });

        var from = DateTime.UtcNow.AddDays(-15);
        var hours = await db.HourlyReadings
            .Where(h => h.Timestamp >= from && meterIds.Contains(h.MeterId))
            .GroupBy(h => h.Timestamp)
            .Select(g => new { Timestamp = g.Key, Total = g.Sum(x => x.Consumption) })
            .OrderBy(x => x.Timestamp)
            .ToListAsync();
        return Ok(hours.Select(h => new { timestamp = DateTime.SpecifyKind(h.Timestamp, DateTimeKind.Utc), consumption = Math.Round(h.Total, 2) }));
    }

        // GET /stats/zone-comparison?days=30
    // Average kWh per meter for each zone: the latest `days` days of readings, and the same number of days before that.
    [HttpGet("zone-comparison")]
    [Authorize(Roles = "enterprise")]
    public async Task<IActionResult> ZoneComparison([FromQuery] int days = 30)
    {
        days = Math.Clamp(days, 1, 366);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var latest = await db.Readings.MaxAsync(r => (DateOnly?)r.Date) ?? today; // end at the newest reading, not at "today"
        var currentFrom = latest.AddDays(-(days - 1));
        var previousFrom = currentFrom.AddDays(-days);

        var totals = await (from r in db.Readings.Where(r => r.Date >= previousFrom && r.Date <= latest)
                            join m in db.Meters on r.MeterId equals m.Id
                            group r by new { m.ZoneId, IsCurrent = r.Date >= currentFrom } into g
                            select new { g.Key.ZoneId, g.Key.IsCurrent, Total = g.Sum(x => x.Difference) }).ToListAsync();

        // Only meters that actually have readings count, so a zone with a few silent meters is not unfairly low.
        var meterZones = await (from r in db.Readings.Where(r => r.Date >= previousFrom && r.Date <= latest)
                                join m in db.Meters on r.MeterId equals m.Id
                                select new { m.ZoneId, r.MeterId }).Distinct().ToListAsync();
        var meterCounts = meterZones.GroupBy(x => x.ZoneId).ToDictionary(g => g.Key, g => g.Count());

        var zones = await db.Zones.OrderBy(z => z.Name).Select(z => new { z.Id, z.Name }).ToListAsync();
        double Average(string zone, bool current)
        {
            var count = meterCounts.GetValueOrDefault(zone);
            if (count == 0) return 0;
            var total = totals.Where(t => t.ZoneId == zone && t.IsCurrent == current).Sum(t => t.Total);
            return Math.Round(total / count, 1);
        }
        return Ok(zones.Select(z => new { zoneId = z.Id, zoneName = z.Name, value = Average(z.Id, true), previous = Average(z.Id, false) }));
    }

        // GET /stats/zone-series?granularity=hour|day
    // Total kWh per zone per hour (last 15 days) or per day (last 366 days). Enterprise only.
    [HttpGet("zone-series")]
    [Authorize(Roles = "enterprise")]
    public async Task<IActionResult> ZoneSeries([FromQuery] string granularity = "hour")
    {
        var names = await db.Zones.ToDictionaryAsync(z => z.Id, z => z.Name);

        if (granularity == "day")
        {
            var annum = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(-366);
            var days = await (from r in db.Readings.Where(r => r.Date >= annum)
                              join m in db.Meters on r.MeterId equals m.Id
                              group r by new { m.ZoneId, r.Date } into g
                              select new { g.Key.ZoneId, g.Key.Date, Total = g.Sum(x => x.Difference) }).ToListAsync();
            return Ok(days.Select(d => new { zoneName = names.GetValueOrDefault(d.ZoneId, d.ZoneId), timestamp = $"{d.Date:yyyy-MM-dd}T00:00:00Z", consumption = Math.Round(d.Total, 2) }));
        }

        if (granularity != "hour") return BadRequest(new { code = "VALIDATION", message = "granularity must be hour or day." });

        var since = DateTime.UtcNow.AddDays(-15);
        var hours = await (from h in db.HourlyReadings.Where(h => h.Timestamp >= since)
                        join m in db.Meters on h.MeterId equals m.Id
                           group h by new { m.ZoneId, h.Timestamp } into g
                           select new { g.Key.ZoneId, g.Key.Timestamp, Total = g.Sum(x => x.Consumption) }).ToListAsync();
        return Ok(hours.Select(h => new { zoneName = names.GetValueOrDefault(h.ZoneId, h.ZoneId), timestamp = DateTime.SpecifyKind(h.Timestamp, DateTimeKind.Utc), consumption = Math.Round(h.Total, 2) }));
    }

        // GET /stats/zone-map: one row per zone with its position and the numbers shown in the marker popup.
    [HttpGet("zone-map")]
    [Authorize(Roles = "enterprise")]
    public async Task<IActionResult> ZoneMap()
    {
        var latest = await db.Readings.MaxAsync(r => (DateOnly?)r.Date) ?? DateOnly.FromDateTime(DateTime.UtcNow);
        var monthStart = new DateOnly(latest.Year, latest.Month, 1);

        var zones = await db.Zones.OrderBy(z => z.Name).ToListAsync();
        var users = await db.Users
            .Where(u => u.Role == "end-user" && u.Status == "Active" && u.ZoneId != null)
            .GroupBy(u => u.ZoneId)
            .Select(g => new { ZoneId = g.Key, Count = g.Count() }).ToListAsync();
        var usage = await (from r in db.Readings.Where(r => r.Date >= monthStart && r.Date <= latest)
                           join m in db.Meters on r.MeterId equals m.Id
                           group r by m.ZoneId into g
                           select new { ZoneId = g.Key, Total = g.Sum(x => x.Difference) }).ToListAsync();
        var critical = await db.Alerts
            .Where(a => a.Severity == "Critical" && a.Status == "Open")
            .GroupBy(a => a.ZoneId)
            .Select(g => new { ZoneId = g.Key, Count = g.Count() }).ToListAsync();

        return Ok(zones.Select(z => new
        {
            zoneId = z.Id,
            zoneName = z.Name,
            location = z.Location,
            status = z.Status,
            latitude = z.Latitude,
            longitude = z.Longitude,
            users = users.FirstOrDefault(u => u.ZoneId == z.Id)?.Count ?? 0,
            monthKwh = Math.Round(usage.FirstOrDefault(u => u.ZoneId == z.Id)?.Total ?? 0, 1),
            month = $"{latest:yyyy-MM}",
            criticalAlerts = critical.FirstOrDefault(c => c.ZoneId == z.Id)?.Count ?? 0,
        }));
    }
}