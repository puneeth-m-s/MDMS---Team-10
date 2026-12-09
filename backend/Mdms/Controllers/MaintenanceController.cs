using Mdms.Common;
using Mdms.Data;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

[ApiController]
[Authorize(Roles = Roles.Enterprise)]
[Route("maintenance")]
public class MaintenanceController(AppDbContext db, AuditService audit) : ControllerBase
{
    [HttpPost("retention-cleanup")]
    public async Task<IActionResult> RetentionCleanup()
    {
        var settings = await db.EnterpriseSettings.AsNoTracking().FirstOrDefaultAsync();
        var dataYears = settings is { DataRetentionYears: > 0 } ? settings.DataRetentionYears : 5;
        var auditYears = settings is { AuditRetentionYears: > 0 } ? settings.AuditRetentionYears : 5;

        var dataCutoffDate = DateOnly.FromDateTime(DateTime.UtcNow.AddYears(-dataYears));
        var dataCutoffTime = DateTime.UtcNow.AddYears(-dataYears);
        var auditCutoffTime = DateTime.UtcNow.AddYears(-auditYears);

        var deletedReadings = await db.Readings.Where(r => r.Date < dataCutoffDate).ExecuteDeleteAsync();
        var deletedHourly = await db.HourlyReadings.Where(h => h.Timestamp < dataCutoffTime).ExecuteDeleteAsync();
        var deletedAuditLogs = await db.AuditLogs.Where(a => a.Timestamp < auditCutoffTime).ExecuteDeleteAsync();

        audit.Record(
            User,
            "Retention cleanup",
            $"Removed {deletedReadings} daily readings, {deletedHourly} hourly readings (> {dataYears}y), {deletedAuditLogs} audit logs (> {auditYears}y)");
        await db.SaveChangesAsync();

        return Ok(new
        {
            dataRetentionYears = dataYears,
            auditRetentionYears = auditYears,
            deletedReadings,
            deletedHourly,
            deletedAuditLogs,
        });
    }
}
