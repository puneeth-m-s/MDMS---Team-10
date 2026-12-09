using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Mdms.Controllers;

[Route("bills")]
public class BillsController(AppDbContext db) : ResourceController<Bill>(db)
{
    protected override IQueryable<Bill> Scope(IQueryable<Bill> q, CurrentUser me)
    {
        var ids = VisibleMeterIds(me);
        return q.Where(b => ids.Contains(b.MeterId));
    }
}

[Route("billDays")]
public class BillDaysController(AppDbContext db) : ResourceController<BillDay>(db)
{
    protected override IQueryable<BillDay> Scope(IQueryable<BillDay> q, CurrentUser me)
    {
        var meterIds = VisibleMeterIds(me);
        var billIds = Db.Bills.Where(b => meterIds.Contains(b.MeterId)).Select(b => b.Id);
        return q.Where(d => billIds.Contains(d.BillId));
    }
}

[Route("chartSeries")]
public class ChartSeriesController(AppDbContext db) : ResourceController<ChartSeries>(db)
{
    protected override IQueryable<ChartSeries> Scope(IQueryable<ChartSeries> q, CurrentUser me)
    {
        switch (me.Role)
        {
            case Roles.Enterprise:
                return q;
            case Roles.ZoneAdmin:
                var customerIds = Db.Users.Where(u => u.ZoneId == me.ZoneKey).Select(u => u.Id);
                return q.Where(c => (c.Scope == "zone" && c.ScopeId == me.ZoneKey)
                                 || (c.Scope == "user" && customerIds.Contains(c.ScopeId)));
            case Roles.EndUser:
                return q.Where(c => c.Scope == "user" && c.ScopeId == me.Id);
            default:
                return q.Where(_ => false);
        }
    }
}

[Route("readings")]
public class ReadingsController(AppDbContext db) : ResourceController<MeterReading>(db)
{
    protected override IQueryable<MeterReading> Scope(IQueryable<MeterReading> q, CurrentUser me)
    {
        var ids = VisibleMeterIds(me);
        var years = Db.EnterpriseSettings.Select(s => s.DataRetentionYears).FirstOrDefault();
        var cutoff = DateOnly.FromDateTime(DateTime.UtcNow.AddYears(-(years > 0 ? years : 5)));
        return q.Where(r => ids.Contains(r.MeterId) && r.Date >= cutoff);
    }
}

[Route("hourlyReadings")]
public class HourlyReadingsController(AppDbContext db) : ResourceController<HourlyReading>(db)
{
    protected override IQueryable<HourlyReading> Scope(IQueryable<HourlyReading> q, CurrentUser me)
    {
        var ids = VisibleMeterIds(me);
        var years = Db.EnterpriseSettings.Select(s => s.DataRetentionYears).FirstOrDefault();
        var cutoff = DateTime.UtcNow.AddYears(-(years > 0 ? years : 5));
        return q.Where(r => ids.Contains(r.MeterId) && r.Timestamp >= cutoff);
    }
}

[Route("alerts")]
public class AlertsController(AppDbContext db) : ResourceController<Alert>(db)
{
    protected override IQueryable<Alert> Scope(IQueryable<Alert> q, CurrentUser me)
    {
        var ids = VisibleMeterIds(me);
        return q.Where(a => ids.Contains(a.MeterId));
    }
}

public record ExportAuditRequest(string Format, string Resource);

[Authorize(Roles = Roles.Enterprise)] // anyone else gets 403 Forbidden
[Route("auditLogs")]
public class AuditLogsController(AppDbContext db, Mdms.Services.AuditService audit) : ResourceController<AuditLog>(db)
{
    protected override IQueryable<AuditLog> Scope(IQueryable<AuditLog> q, CurrentUser me)
    {
        var years = Db.EnterpriseSettings.Select(s => s.AuditRetentionYears).FirstOrDefault();
        var cutoff = DateTime.UtcNow.AddYears(-(years > 0 ? years : 5));
        return q.Where(a => a.Timestamp >= cutoff);
    }

    [HttpPost("export")]
    [Authorize]
    public async Task<IActionResult> RecordExport([FromBody] ExportAuditRequest req)
    {
        var format = string.IsNullOrWhiteSpace(req.Format) ? "CSV" : req.Format.Trim().ToUpperInvariant();
        var resource = string.IsNullOrWhiteSpace(req.Resource) ? "Report" : req.Resource.Trim();
        audit.Record(User, $"Export {format}", resource);
        await Db.SaveChangesAsync();
        return NoContent();
    }
}
