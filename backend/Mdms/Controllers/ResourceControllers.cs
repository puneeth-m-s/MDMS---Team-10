using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Mdms.Controllers;

// [Route("zones")]
// public class ZonesController(AppDbContext db) : ResourceController<Zone>(db)
// {
//     protected override IQueryable<Zone> Scope(IQueryable<Zone> q, CurrentUser me) => me.Role switch
//     {
//         Roles.Enterprise => q,
//         Roles.ZoneAdmin or Roles.EndUser => q.Where(z => z.Id == me.ZoneKey),
//         _ => q.Where(_ => false),
//     };
// }

// [Route("users")]
// public class UsersController(AppDbContext db) : ResourceController<AppUser>(db)
// {
//     protected override IQueryable<AppUser> Scope(IQueryable<AppUser> q, CurrentUser me) => me.Role switch
//     {
//         Roles.Enterprise => q,
//         Roles.ZoneAdmin => q.Where(u => u.ZoneId == me.ZoneKey),
//         Roles.EndUser => q.Where(u => u.Id == me.Id),
//         _ => q.Where(_ => false),
//     };
// }

// [Route("meters")]
// public class MetersController(AppDbContext db) : ResourceController<Meter>(db)
// {
//     protected override IQueryable<Meter> Scope(IQueryable<Meter> q, CurrentUser me)
//     {
//         var ids = VisibleMeterIds(me);
//         return q.Where(m => ids.Contains(m.Id));
//     }
// }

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
        return q.Where(r => ids.Contains(r.MeterId));
    }
}

[Route("hourlyReadings")]
public class HourlyReadingsController(AppDbContext db) : ResourceController<HourlyReading>(db)
{
    protected override IQueryable<HourlyReading> Scope(IQueryable<HourlyReading> q, CurrentUser me)
    {
        var ids = VisibleMeterIds(me);
        return q.Where(r => ids.Contains(r.MeterId));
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

// Notifications are personal: every role sees only its own, even the Enterprise.
// [Route("notifications")]
// public class NotificationsController(AppDbContext db) : ResourceController<AppNotification>(db)
// {
//     protected override IQueryable<AppNotification> Scope(IQueryable<AppNotification> q, CurrentUser me) =>
//         q.Where(n => n.UserId == me.Id);
// }

[Authorize(Roles = Roles.Enterprise)] // anyone else gets 403 Forbidden
[Route("auditLogs")]
public class AuditLogsController(AppDbContext db) : ResourceController<AuditLog>(db)
{
    protected override IQueryable<AuditLog> Scope(IQueryable<AuditLog> q, CurrentUser me) => q;
}

// [Route("zoneSettings")]
// public class ZoneSettingsController(AppDbContext db) : ResourceController<ZoneSettings>(db)
// {
//     protected override IQueryable<ZoneSettings> Scope(IQueryable<ZoneSettings> q, CurrentUser me) => me.Role switch
//     {
//         Roles.Enterprise => q,
//         Roles.ZoneAdmin => q.Where(s => s.ZoneId == me.ZoneKey),
//         _ => q.Where(_ => false),
//     };
// }

// Every logged-in role may read the organisation settings (the auto-logout timer, language, currency).
// Only the Enterprise will be allowed to change them, in 3.4.
// [Route("enterpriseSettings")]
// public class EnterpriseSettingsController(AppDbContext db) : ResourceController<EnterpriseSettings>(db)
// {
//     protected override IQueryable<EnterpriseSettings> Scope(IQueryable<EnterpriseSettings> q, CurrentUser me) => q;
// }