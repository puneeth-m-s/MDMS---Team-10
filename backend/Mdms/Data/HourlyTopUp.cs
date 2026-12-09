using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Data;

/// <summary>
/// Dev data only: makes sure every active meter has hourly readings for the last 14 days,
/// so the Day and Week charts always have something to show. Safe to run on every start.
/// </summary>
public static class HourlyTopUp
{
    private const int Days = 14;

    // Typical household shape: quiet at night, small morning peak, big evening peak (kWh weight per hour).
    private static readonly double[] Profile =
    [
        0.25, 0.2, 0.2, 0.2, 0.25, 0.4, 0.7, 0.9, 0.8, 0.6, 0.5, 0.5,
        0.55, 0.5, 0.45, 0.5, 0.6, 0.8, 1.1, 1.3, 1.4, 1.2, 0.8, 0.4,
    ];

    public static async Task RunAsync(AppDbContext db, ILogger logger)
    {
        var now = DateTime.UtcNow;
        var today = new DateTime(now.Year, now.Month, now.Day, 0, 0, 0, DateTimeKind.Utc);
        var start = today.AddDays(-(Days - 1));
        var end = new DateTime(now.Year, now.Month, now.Day, now.Hour, 0, 0, DateTimeKind.Utc).AddHours(-1); // last full hour

        var meters = await db.Meters.Where(m => m.Status == "Active").ToListAsync();
        var existing = await db.HourlyReadings
            .Where(h => h.Timestamp >= start)
            .Select(h => new { h.MeterId, h.Timestamp })
            .ToListAsync();
        var have = existing.Select(e => (e.MeterId, e.Timestamp.Ticks)).ToHashSet();

        var added = 0;
        foreach (var meter in meters)
        {
            var random = new Random(meter.Id.Aggregate(17, (hash, c) => unchecked(hash * 31 + c)));
            var size = 0.6 + random.NextDouble() * 0.9; // bigger or smaller household
            var reading = meter.LastReading;

            for (var time = start; time <= end; time = time.AddHours(1))
            {
                var consumption = Math.Round(size * Profile[time.Hour] * (0.8 + random.NextDouble() * 0.4), 2);
                reading = Math.Round(reading + consumption, 2);
                if (have.Contains((meter.Id, time.Ticks))) continue;

                db.HourlyReadings.Add(new HourlyReading
                {
                    Id = $"hr-{meter.Id}-{time:yyyyMMddHH}",
                    MeterId = meter.Id,
                    Timestamp = time,
                    Reading = reading,
                    Consumption = consumption,
                });
                added++;
            }
        }

        if (added > 0) await db.SaveChangesAsync();
        logger.LogInformation("Hourly top-up added {Count} readings.", added);
    }
}