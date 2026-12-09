using Mdms.Common;
using Mdms.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record BillingSummary(decimal BilledThisMonth, decimal CollectedThisMonth, decimal Outstanding, int OverdueCount);

[ApiController]
[Authorize(Roles = Roles.ZoneAdmin + "," + Roles.Enterprise)]
[Route("stats/billing-summary")]
public class BillingStatsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var now = DateTime.UtcNow;
        var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var nextMonth = monthStart.AddMonths(1);
        var bills = db.Bills.AsNoTracking();
        var payments = db.Payments.AsNoTracking();

        if (User.IsInRole(Roles.ZoneAdmin))
        {
            var zoneId = User.FindFirst("zoneId")?.Value;
            if (string.IsNullOrWhiteSpace(zoneId)) return Forbid();
            var meterIds = db.Meters.Where(m => m.ZoneId == zoneId).Select(m => m.Id);
            bills = bills.Where(b => meterIds.Contains(b.MeterId));
            payments = payments.Where(p => meterIds.Contains(p.MeterId));
        }

        var billed = await bills.Where(b => b.GeneratedAt >= monthStart && b.GeneratedAt < nextMonth)
            .SumAsync(b => (decimal?)b.Amount) ?? 0m;
        var collected = await payments.Where(p => p.Status == "Success" && p.CreatedAt >= monthStart && p.CreatedAt < nextMonth)
            .SumAsync(p => (decimal?)p.Amount) ?? 0m;
        var outstanding = await bills.Where(b => b.Status != "Paid").SumAsync(b => (decimal?)b.Amount) ?? 0m;
        var overdue = await bills.CountAsync(b => b.Status == "Overdue");

        return Ok(new BillingSummary(billed, collected, outstanding, overdue));
    }
}
