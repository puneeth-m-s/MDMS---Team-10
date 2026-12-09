using Mdms.Data;
using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Services;

public record IngestReadingItem(string MeterId, DateTime? Timestamp, double? Consumption, double? Reading, string? Notes);
public record IngestResult(int Accepted, int Skipped, DateTime SyncedAt);

public class ReadingIngestionService(AppDbContext db, AlertEngineService alertEngine)
{
    public async Task<IngestResult> IngestAsync(IReadOnlyList<IngestReadingItem> items)
    {
        if (items.Count == 0) return new IngestResult(0, 0, DateTime.UtcNow);

        var meterIds = items.Select(i => i.MeterId).Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        var meters = await db.Meters.Where(m => meterIds.Contains(m.Id) && m.Status == "Active")
            .ToDictionaryAsync(m => m.Id);
        var settingsByZone = await db.ZoneSettings.AsNoTracking().ToDictionaryAsync(s => s.ZoneId);

        int accepted = 0, skipped = 0;

        foreach (var item in items)
        {
            if (string.IsNullOrWhiteSpace(item.MeterId) || !meters.TryGetValue(item.MeterId, out var meter))
            {
                skipped++;
                continue;
            }

            var ts = (item.Timestamp ?? DateTime.UtcNow).ToUniversalTime();
            var delta = item.Consumption.HasValue
                ? Math.Max(0, item.Consumption.Value)
                : item.Reading.HasValue
                    ? Math.Max(0, item.Reading.Value - meter.LastReading)
                    : 0;
            delta = Math.Round(delta, 2);

            var newTotalReading = Math.Round(meter.LastReading + delta, 2);
            var hourBucket = new DateTime(ts.Year, ts.Month, ts.Day, ts.Hour, 0, 0, DateTimeKind.Utc);
            var dayBucket = DateOnly.FromDateTime(ts);

            var hourly = await db.HourlyReadings.FirstOrDefaultAsync(h => h.MeterId == meter.Id && h.Timestamp == hourBucket);
            if (hourly is null)
            {
                db.HourlyReadings.Add(new HourlyReading
                {
                    Id = $"hr-{meter.Id}-{hourBucket:yyyyMMddHH}",
                    MeterId = meter.Id,
                    Timestamp = hourBucket,
                    Reading = newTotalReading,
                    Consumption = delta,
                });
            }
            else
            {
                hourly.Consumption = Math.Round(hourly.Consumption + delta, 2);
                hourly.Reading = newTotalReading;
            }

            var daily = await db.Readings.FirstOrDefaultAsync(r => r.MeterId == meter.Id && r.Date == dayBucket);
            if (daily is null)
            {
                db.Readings.Add(new MeterReading
                {
                    Id = $"rd-{meter.Id}-{dayBucket:yyyyMMdd}",
                    MeterId = meter.Id,
                    Date = dayBucket,
                    Reading = newTotalReading,
                    Difference = delta,
                    Notes = string.IsNullOrWhiteSpace(item.Notes) ? "Live reading" : item.Notes.Trim(),
                });
            }
            else
            {
                daily.Difference = Math.Round(daily.Difference + delta, 2);
                daily.Reading = newTotalReading;
                if (!string.IsNullOrWhiteSpace(item.Notes)) daily.Notes = item.Notes.Trim();
            }

            meter.LastReading = newTotalReading;
            if (ts > meter.LastReadingAt) meter.LastReadingAt = ts;

            settingsByZone.TryGetValue(meter.ZoneId, out var zoneSettings);
            await alertEngine.EvaluateReadingAsync(meter, daily?.Difference ?? delta, zoneSettings);

            accepted++;
        }

        if (accepted > 0) await db.SaveChangesAsync();
        return new IngestResult(accepted, skipped, DateTime.UtcNow);
    }
}
