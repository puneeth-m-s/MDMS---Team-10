using System.Text.RegularExpressions;
using Mdms.Data;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record GenerateBillsRequest(string Month, bool Rebuild = false);

[ApiController]
[Authorize]
[Route("billing")]
// public class BillingController(AppDbContext db, BillingService billing, IWebHostEnvironment env) : ControllerBase
public class BillingController(AppDbContext db, BillingService billing, AuditService audit, IWebHostEnvironment env) : ControllerBase
{
    // The front end reads the tariff from here, so the values are written in one place only.
    [HttpGet("tariff")]
    public IActionResult Tariff() => Ok(TariffRates.Official);

    [Authorize(Roles = "enterprise")]
    [HttpPost("generate")]
    public async Task<IActionResult> Generate(GenerateBillsRequest req)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        if (req.Month is null || !Regex.IsMatch(req.Month, @"^\d{4}-(0[1-9]|1[0-2])$"))
            return BadRequest(new { code = "VALIDATION", message = "Month must look like 2026-11." });
        if (DateOnly.ParseExact(req.Month + "-01", "yyyy-MM-dd").AddMonths(1) > today)
            return BadRequest(new { code = "VALIDATION", message = "That month has not finished yet." });

        // Development only: throw away unpaid bills of the month so the seeded fake bills can be rebuilt.
        if (req.Rebuild && env.IsDevelopment())
        {
            // var ids = db.Bills.Where(b => b.Month == req.Month && b.Status != "Paid").Select(b => b.Id);
            var ids = db.Bills.Where(b => b.Month == req.Month).Select(b => b.Id);
            await db.BillDays.Where(d => ids.Contains(d.BillId)).ExecuteDeleteAsync();
            await db.Bills.Where(b => ids.Contains(b.Id)).ExecuteDeleteAsync();
        }


        // return Ok(await billing.GenerateAsync(req.Month, today));
        var result = await billing.GenerateAsync(req.Month, today);
audit.Record(User, "Generate bills", $"Bills {req.Month}: {result.Created} created");
await db.SaveChangesAsync();
return Ok(result);
    }

    // Runs the overdue check now. In Development, ?asOf=2026-12-20 pretends it is that day (for testing the late fee).
[Authorize(Roles = "enterprise")]
[HttpPost("mark-overdue")]
public async Task<IActionResult> MarkOverdue([FromQuery] DateOnly? asOf)
{
    var today = env.IsDevelopment() && asOf is not null ? asOf.Value : DateOnly.FromDateTime(DateTime.UtcNow);
    return Ok(new { marked = await billing.MarkOverdueAsync(today) });
}
}