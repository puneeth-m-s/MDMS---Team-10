using System.Text.Json;
using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Data;

/// <summary>
/// Fills an EMPTY database from db.json (written by the team's generateData script).
/// If the database already has zones, it does nothing, so it is safe to run on every start.
/// </summary>
public static class DbSeeder
{
    // Mirrors the top-level keys of db.json.
    private class SeedData
    {
        public List<Zone> Zones { get; set; } = [];
        public List<AppUser> Users { get; set; } = [];
        public List<Meter> Meters { get; set; } = [];
        public List<Bill> Bills { get; set; } = [];
        public List<BillDay> BillDays { get; set; } = [];
        public List<ChartSeries> ChartSeries { get; set; } = [];
        public List<MeterReading> Readings { get; set; } = [];
        public List<HourlyReading> HourlyReadings { get; set; } = [];
        public List<Alert> Alerts { get; set; } = [];
        public List<AppNotification> Notifications { get; set; } = [];
        public List<AuditLog> AuditLogs { get; set; } = [];
        public List<ZoneSettings> ZoneSettings { get; set; } = [];
        public List<EnterpriseSettings> EnterpriseSettings { get; set; } = [];
    }

    public static async Task SeedAsync(AppDbContext db, string jsonPath, ILogger logger)
    {
        if (await db.Zones.AnyAsync())
        {
            logger.LogInformation("Database already has data - seeding skipped.");
            return;
        }

        if (!File.Exists(jsonPath))
        {
            logger.LogWarning("Seeding skipped: db.json not found at {Path}.", jsonPath);
            return;
        }

        await using var stream = File.OpenRead(jsonPath);
        var data = await JsonSerializer.DeserializeAsync<SeedData>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web))
                   ?? throw new InvalidOperationException("db.json is empty.");

        // One SaveChanges: EF works out the right insert order from the foreign keys,
        // and everything is saved together or not at all.
        db.Zones.AddRange(data.Zones);
        db.Users.AddRange(data.Users);
        db.Meters.AddRange(data.Meters);
        db.Bills.AddRange(data.Bills);
        db.BillDays.AddRange(data.BillDays);
        db.ChartSeries.AddRange(data.ChartSeries);
        db.Readings.AddRange(data.Readings);
        db.HourlyReadings.AddRange(data.HourlyReadings);
        db.Alerts.AddRange(data.Alerts);
        db.Notifications.AddRange(data.Notifications);
        db.AuditLogs.AddRange(data.AuditLogs);
        db.ZoneSettings.AddRange(data.ZoneSettings);
        db.EnterpriseSettings.AddRange(data.EnterpriseSettings);

        var rows = await db.SaveChangesAsync();
        logger.LogInformation("Seeded {Rows} rows from {Path}.", rows, jsonPath);
    }

    private static readonly Dictionary<string, (double Lat, double Lng)> DefaultZoneCoordinates = new()
    {
        ["zone-mangalore"] = (12.9141, 74.8560),
        ["zone-udupi"] = (13.3409, 74.7421),
        ["zone-surathkal"] = (13.0068, 74.7946),
        ["zone-mulki"] = (13.0913, 74.7943),
    };

    public static async Task EnsureZoneCoordinatesAsync(AppDbContext db, ILogger logger)
    {
        var missing = await db.Zones
            .Where(z => z.Latitude == null || z.Longitude == null)
            .ToListAsync();
        if (missing.Count == 0) return;

        var updated = 0;
        foreach (var zone in missing)
        {
            if (DefaultZoneCoordinates.TryGetValue(zone.Id, out var coords))
            {
                zone.Latitude ??= coords.Lat;
                zone.Longitude ??= coords.Lng;
                updated++;
            }
        }

        if (updated > 0)
        {
            await db.SaveChangesAsync();
            logger.LogInformation("Backfilled coordinates for {Count} seeded zones.", updated);
        }
    }
}