using System.Security.Cryptography;
using System.Text;
using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record ClearMonthRequest(string Month = "2025-12");

[ApiController]
[Authorize(Roles = Roles.Enterprise)]
[Route("billing/dev")]
public class DevelopmentBillingController(AppDbContext db, IWebHostEnvironment environment, AuditService audit) : ControllerBase
{
    [HttpPost("clear-month")]
    public async Task<IActionResult> ClearMonth([FromBody] ClearMonthRequest? req)
    {
        if (!environment.IsDevelopment()) return NotFound();

        var month = string.IsNullOrWhiteSpace(req?.Month) ? "2025-12" : req.Month.Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(month, @"^\d{4}-(0[1-9]|1[0-2])$"))
            return BadRequest(new { code = "VALIDATION", message = "Month must look like 2025-12." });

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        if (DateOnly.ParseExact(month + "-01", "yyyy-MM-dd").AddMonths(1) > today)
            return BadRequest(new { code = "VALIDATION", message = "That month has not finished yet." });

        var totalForMonth = await db.Bills.CountAsync(b => b.Month == month);
        var removableIds = db.Bills
            .Where(b => b.Month == month && b.Status != "Paid" && !db.Payments.Any(p => p.BillId == b.Id))
            .Select(b => b.Id);

        await db.BillDays.Where(d => removableIds.Contains(d.BillId)).ExecuteDeleteAsync();
        var cleared = await db.Bills.Where(b => removableIds.Contains(b.Id)).ExecuteDeleteAsync();

        audit.Record(User, "Clear unpaid bills (development)", $"Cleared {cleared} unpaid bills for {month}");
        await db.SaveChangesAsync();
        return Ok(new { month, cleared, kept = totalForMonth - cleared });
    }

    [HttpPost("settle-old")]
    public async Task<IActionResult> SettleOldBills()
    {
        if (!environment.IsDevelopment()) return NotFound();

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var monthStart = new DateTime(today.Year, today.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var bills = await db.Bills.Where(b => b.GeneratedAt < monthStart && b.Status != "Paid")
            .OrderBy(b => b.Month).ToListAsync();
        var ids = bills.Select(b => b.Id).ToArray();
        var successfulBillIds = await db.Payments.Where(p => ids.Contains(p.BillId) && p.Status == "Success")
            .Select(p => p.BillId).ToHashSetAsync();

        var paid = 0;
        var pending = 0;
        var overdue = 0;
        var methods = new[] { "UPI", "Card", "NetBanking" };
        foreach (var bill in bills)
        {
            if (successfulBillIds.Contains(bill.Id))
            {
                bill.Status = "Paid";
                bill.PaidOn ??= today;
                continue;
            }

            var digest = SHA256.HashData(Encoding.UTF8.GetBytes(bill.Id));
            var bucket = digest[0] % 5;
            if (bucket < 3)
            {
                var transactionId = "DEMO" + Convert.ToHexString(digest)[..12];
                db.Payments.Add(new Payment
                {
                    Id = "dev-" + Guid.NewGuid().ToString("N")[..12],
                    BillId = bill.Id,
                    UserId = bill.UserId,
                    MeterId = bill.MeterId,
                    Amount = bill.Amount,
                    Method = methods[digest[1] % methods.Length],
                    Reference = "Development settlement",
                    TransactionId = transactionId,
                    Status = "Success",
                    FailureReason = "",
                    CreatedAt = DateTime.UtcNow,
                });
                bill.Status = "Paid";
                bill.PaidOn = today;
                paid++;
            }
            else if (bucket == 3)
            {
                if (bill.LateFee > 0m) bill.Amount -= bill.LateFee;
                bill.LateFee = 0m;
                bill.Status = "Pending";
                bill.PaidOn = null;
                pending++;
            }
            else
            {
                if (bill.LateFee == 0m)
                {
                    bill.LateFee = TariffRates.Official.LateFee;
                    bill.Amount += bill.LateFee;
                }
                bill.Status = "Overdue";
                bill.PaidOn = null;
                overdue++;
            }
        }

        audit.Record(User, "Settle old bills (development)", $"Paid {paid}, pending {pending}, overdue {overdue}");
        await db.SaveChangesAsync();
        return Ok(new { paid, pending, overdue });
    }
}
