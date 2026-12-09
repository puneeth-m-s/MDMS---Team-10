using Mdms.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mdms.Data;
namespace Mdms.Controllers;

[ApiController]
[Authorize(Roles = Roles.Enterprise)]
[Route("stats")]
public class StatsController : ControllerBase
{
    private readonly AppDbContext _db;   // same DbContext class as your other controllers
    public StatsController(AppDbContext db) => _db = db;

    // GET /stats/user-status?year=2026&group=consumers|admins
    [HttpGet("user-status")]
    public async Task<IActionResult> UserStatus([FromQuery] int year, [FromQuery] string group = "consumers")
    {
        if (year < 2000 || year > 2100)
            return BadRequest(new { code = "VALIDATION", message = "Enter a valid year.", errors = new Dictionary<string, string> { ["year"] = "Enter a valid year." } });

        var roles = group == "admins" ? new[] { Roles.Enterprise, Roles.ZoneAdmin } : new[] { Roles.EndUser };
        var now = DateTime.UtcNow;
        var isCurrentOrFuture = year >= now.Year;
        var yearEnd = isCurrentOrFuture ? now : new DateTime(year, 12, 31, 23, 59, 59, DateTimeKind.Utc);

        var users = await _db.Users
            .Where(u => roles.Contains(u.Role) && u.CreatedAt <= yearEnd)
            .Select(u => new { u.Status, u.DeactivatedAt })
            .ToListAsync();

        var deactivated = users.Count(u => isCurrentOrFuture
            ? u.Status == "Deactivated"
            : u.DeactivatedAt != null && u.DeactivatedAt <= yearEnd);

        return Ok(new { year, group, active = users.Count - deactivated, deactivated });
    }
}