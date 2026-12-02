using System.Security.Cryptography;
using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Data;

/// <summary>Completes one-time development defaults for accounts already in the Phase 1 database.</summary>
public static class Phase2Initializer
{
    private const string ExistingDemoPassword = "Meterwise@123";
    private const int Iterations = 210_000;

    public static async Task InitializeAsync(AppDbContext db, ILogger logger, CancellationToken ct = default)
    {
        var users = await db.Users.Where(user => user.PasswordSalt == "" || user.PasswordHash == "").ToListAsync(ct);
        foreach (var user in users) SetDemoPassword(user);

        var zoneCoordinates = new Dictionary<string, (double Latitude, double Longitude)>(StringComparer.OrdinalIgnoreCase)
        {
            ["zone-mangalore"] = (12.9141, 74.8560),
            ["zone-udupi"] = (13.3409, 74.7421),
            ["zone-surathkal"] = (13.0067, 74.7943),
            ["zone-mulki"] = (13.0919, 74.7935),
        };
        var zones = await db.Zones.ToListAsync(ct);
        var coordinatesUpdated = false;
        foreach (var zone in zones)
        {
            if ((zone.Latitude == 0 || zone.Longitude == 0) && zoneCoordinates.TryGetValue(zone.Id, out var coordinate))
            {
                zone.Latitude = coordinate.Latitude;
                zone.Longitude = coordinate.Longitude;
                coordinatesUpdated = true;
            }
        }
        if (users.Count > 0 || coordinatesUpdated)
        {
            await db.SaveChangesAsync(ct);
            if (users.Count > 0) logger.LogInformation("Initialized Phase 2 demo credentials for {UserCount} existing accounts.", users.Count);
        }
    }

    private static void SetDemoPassword(AppUser user)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        user.PasswordSalt = Convert.ToBase64String(salt);
        user.PasswordHash = Convert.ToBase64String(Rfc2898DeriveBytes.Pbkdf2(ExistingDemoPassword, salt, Iterations, HashAlgorithmName.SHA256, 32));
    }
}
