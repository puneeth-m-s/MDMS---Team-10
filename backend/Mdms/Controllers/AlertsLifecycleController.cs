using System.Security.Claims;
using Mdms.Common;
using Mdms.Data;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record AlertStatusRequest(string Status, string? Note);

[ApiController]
[Authorize(Roles = Roles.ZoneAdmin + "," + Roles.Enterprise)]
[Route("alerts")]
public class AlertsLifecycleController(AppDbContext db, AuditService audit, AlertEngineService alertEngine) : ControllerBase
{
    [HttpPatch("{id}/status")]
    public async Task<IActionResult> UpdateStatus(string id, [FromBody] AlertStatusRequest req)
    {
        if (req.Status is not ("Acknowledged" or "Resolved"))
            return BadRequest(new { code = "VALIDATION", message = "Status must be Acknowledged or Resolved." });

        var alert = await db.Alerts.FirstOrDefaultAsync(a => a.Id == id);
        if (alert is null) return NotFound();

        if (User.IsInRole(Roles.ZoneAdmin))
        {
            var zoneId = User.FindFirst("zoneId")?.Value;
            if (string.IsNullOrWhiteSpace(zoneId) || alert.ZoneId != zoneId) return Forbid();
        }

        if (alert.Status == "Resolved")
            return BadRequest(new { code = "VALIDATION", message = "Resolved alerts cannot be changed." });

        var actor = User.FindFirstValue("name") ?? User.FindFirstValue("sub") ?? "Admin";
        alert.Status = req.Status;
        alert.UpdatedBy = actor;
        alert.UpdatedAt = DateTime.UtcNow;
        alert.Note = req.Note?.Trim() ?? "";

        audit.Record(User, $"Alert {req.Status.ToLowerInvariant()}", $"Alert {alert.Id} ({alert.MeterId}): {alert.Note}");
        await db.SaveChangesAsync();

        return Ok(alert);
    }

    [HttpPost("evaluate")]
    public async Task<IActionResult> Evaluate()
    {
        var created = await alertEngine.EvaluateGapsAsync();
        return Ok(new { created });
    }
}
