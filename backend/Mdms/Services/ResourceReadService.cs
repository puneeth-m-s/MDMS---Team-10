using System.Security.Claims;
using Mdms.Common;
using Mdms.Contracts;
using Mdms.Data;
using Mdms.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Services;

public sealed class ResourceReadService<T>(AppDbContext db, IHttpContextAccessor http) : IResourceReadService<T> where T : class
{
    public async Task<ResourceListResult> ListAsync(IQueryCollection query, CancellationToken cancellationToken = default)
    {
        var result = await ApplyScope(db.Set<T>().AsNoTracking()).ToPagedResultAsync(query, cancellationToken);
        var rows = result.Rows.Select(ApiDtoMapper.Map).ToArray();
        var envelope = result.Envelope is not null ? new PageEnvelope<object>
        {
            First = result.Envelope.First, Prev = result.Envelope.Prev, Next = result.Envelope.Next,
            Last = result.Envelope.Last, Pages = result.Envelope.Pages, Items = result.Envelope.Items, Data = rows.ToList(),
        } : null;
        return new ResourceListResult(rows, result.Total, envelope);
    }

    public async Task<object?> GetByIdAsync(string id, CancellationToken cancellationToken = default)
    {
        var entity = await ApplyScope(db.Set<T>().AsNoTracking())
            .SingleOrDefaultAsync(row => EF.Property<string>(row, "Id") == id, cancellationToken);
        return entity is null ? null : ApiDtoMapper.Map(entity);
    }

    private IQueryable<T> ApplyScope(IQueryable<T> source)
    {
        var principal = http.HttpContext?.User;
        var role = principal?.FindFirstValue(ClaimTypes.Role);
        var userId = principal?.FindFirstValue(ClaimTypes.NameIdentifier);
        var zoneId = principal?.FindFirstValue("zone_id");
        if (role == "enterprise") return source;
        if (string.IsNullOrEmpty(userId)) return source.Where(_ => false);

        if (typeof(T) == typeof(AppUser))
        {
            var rows = (IQueryable<AppUser>)(object)source;
            rows = role == "zone-admin" ? rows.Where(x => x.ZoneId == zoneId) : rows.Where(x => x.Id == userId);
            return (IQueryable<T>)(object)rows;
        }
        if (typeof(T) == typeof(Zone))
        {
            var rows = (IQueryable<Zone>)(object)source;
            return (IQueryable<T>)(object)(role == "zone-admin" ? rows.Where(x => x.Id == zoneId) : db.Zones.Where(x => x.Id == db.Users.Where(u => u.Id == userId).Select(u => u.ZoneId).FirstOrDefault()));
        }
        if (typeof(T) == typeof(Meter))
        {
            var rows = (IQueryable<Meter>)(object)source;
            return (IQueryable<T>)(object)(role == "zone-admin" ? rows.Where(x => x.ZoneId == zoneId) : rows.Where(x => x.OwnerId == userId));
        }
        if (typeof(T) == typeof(Bill))
        {
            var rows = (IQueryable<Bill>)(object)source;
            return (IQueryable<T>)(object)(role == "end-user" ? rows.Where(x => x.UserId == userId) : rows.Where(_ => false));
        }
        if (typeof(T) == typeof(BillDay))
        {
            var rows = (IQueryable<BillDay>)(object)source;
            var allowedBills = db.Bills.Where(x => x.UserId == userId).Select(x => x.Id);
            return (IQueryable<T>)(object)(role == "end-user" ? rows.Where(x => allowedBills.Contains(x.BillId)) : rows.Where(_ => false));
        }
        if (typeof(T) == typeof(MeterReading) || typeof(T) == typeof(HourlyReading))
        {
            var meterIds = role == "zone-admin"
                ? db.Meters.Where(x => x.ZoneId == zoneId).Select(x => x.Id)
                : db.Meters.Where(x => x.OwnerId == userId).Select(x => x.Id);
            if (typeof(T) == typeof(MeterReading)) return (IQueryable<T>)(object)((IQueryable<MeterReading>)(object)source).Where(x => meterIds.Contains(x.MeterId));
            return (IQueryable<T>)(object)((IQueryable<HourlyReading>)(object)source).Where(x => meterIds.Contains(x.MeterId));
        }
        if (typeof(T) == typeof(Alert))
        {
            var rows = (IQueryable<Alert>)(object)source;
            return (IQueryable<T>)(object)(role == "zone-admin" ? rows.Where(x => x.ZoneId == zoneId) : rows.Where(_ => false));
        }
        if (typeof(T) == typeof(AppNotification))
            return (IQueryable<T>)(object)((IQueryable<AppNotification>)(object)source).Where(x => x.UserId == userId);
        if (typeof(T) == typeof(ZoneSettings))
        {
            var rows = (IQueryable<ZoneSettings>)(object)source;
            return (IQueryable<T>)(object)(role == "zone-admin" ? rows.Where(x => x.ZoneId == zoneId) : rows.Where(_ => false));
        }
        if (typeof(T) == typeof(AuditLog))
        {
            var rows = (IQueryable<AuditLog>)(object)source;
            return (IQueryable<T>)(object)(role == "zone-admin" ? rows.Where(x => x.UserId == userId) : rows.Where(_ => false));
        }
        if (typeof(T) == typeof(ChartSeries))
        {
            var rows = (IQueryable<ChartSeries>)(object)source;
            return (IQueryable<T>)(object)(role == "zone-admin" ? rows.Where(x => x.Scope == "zone" && x.ScopeId == zoneId) : rows.Where(x => x.Scope == "user" && x.ScopeId == userId));
        }
        if (typeof(T) == typeof(EnterpriseSettings)) return source.Where(_ => false);
        return source.Where(_ => false);
    }
}