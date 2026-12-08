using Mdms.Data;
using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Services;


// public class BillingService(AppDbContext db)
public class BillingService(AppDbContext db, AuditService audit)
{
    public async Task<GenerationResult> GenerateAsync(string month, DateOnly today)
    {
        var first = DateOnly.ParseExact(month + "-01", "yyyy-MM-dd");
        var last = first.AddMonths(1).AddDays(-1);
        var due = first.AddMonths(1).AddDays(11); // the 12th of the following month
        var overdue = due < today;
        var tariff = TariffRates.Official;

        var billed = (await db.Bills.Where(b => b.Month == month).Select(b => b.MeterId).ToListAsync()).ToHashSet();
        var meters = await db.Meters.Where(m => m.Status == "Active" && !billed.Contains(m.Id)).ToListAsync();
        var readings = (await db.Readings.Where(r => r.Date >= first && r.Date <= last).OrderBy(r => r.Date).ToListAsync())
            .ToLookup(r => r.MeterId);

        int created = 0, noReadings = 0;
        foreach (var meter in meters)
        {
            var days = readings[meter.Id].ToList();
            if (days.Count == 0) { noReadings++; continue; }

            var units = days.Sum(d => (decimal)d.Difference);
            var bill = BillCalculator.Calculate(units, tariff, overdue);
            var billId = Guid.NewGuid().ToString("N")[..12];

            db.Bills.Add(new Bill
            {
                Id = billId, UserId = meter.OwnerId, MeterId = meter.Id, Month = month,
                Units = bill.Units, EnergyCharge = bill.EnergyCharge, FixedCharge = bill.FixedCharge,
                Tax = bill.Tax, LateFee = bill.LateFee, Amount = bill.Total,
                DueDate = due, Status = overdue ? "Overdue" : "Pending", GeneratedAt = DateTime.UtcNow,
            });
            db.BillDays.AddRange(AllocateDays(billId, days, bill, tariff));
            if (!overdue)
    db.Notifications.Add(new AppNotification
    {
        Id = "n-" + Guid.NewGuid().ToString("N")[..12], UserId = meter.OwnerId,
        Title = "New bill generated", Type = "Billing", Read = false, CreatedAt = DateTime.UtcNow,
        Message = $"Your bill for {month} is Rs {bill.Total:0.00}, due on {due:dd MMM yyyy}.",
    });
            created++;
        }

        await db.SaveChangesAsync();
        return new GenerationResult(month, created, billed.Count, noReadings);
    }
// Pending bills past their due date become Overdue and get the flat late fee, once.
// Paid bills are never touched, and a bill that is already Overdue is not charged again.
public async Task<int> MarkOverdueAsync(DateOnly today)
{
    var late = await db.Bills.Where(b => b.Status == "Pending" && b.DueDate < today).ToListAsync();
    if (late.Count == 0) return 0;

    foreach (var bill in late)
    {
        bill.Status = "Overdue";
        bill.LateFee = TariffRates.Official.LateFee;
        bill.Amount += bill.LateFee;
        db.Notifications.Add(new AppNotification
        {
            Id = "n-" + Guid.NewGuid().ToString("N")[..12], UserId = bill.UserId,
            Title = "Bill overdue", Type = "Billing", Read = false, CreatedAt = DateTime.UtcNow,
            Message = $"Your bill for {bill.Month} is overdue. A late fee of Rs {bill.LateFee:0.00} was added.",
        });
    }

    var system = new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity(
        [new System.Security.Claims.Claim("sub", "system"), new System.Security.Claims.Claim("name", "System")]));
    audit.Record(system, "Mark bills overdue", $"{late.Count} bills");

    await db.SaveChangesAsync();
    return late.Count;
}
    // Each day pays for the energy that moved the month's running total through the slabs,
    // plus an equal share of the fixed charge, plus tax. The last day takes the rounding cent,
    // so the table adds up exactly to the bill (the late fee is a separate line, not in the days).
    private static List<BillDay> AllocateDays(string billId, List<MeterReading> days, BillBreakdown bill, TariffRates tariff)
    {
        var result = new List<BillDay>();
        var billTotal = bill.Total - bill.LateFee;
        decimal running = 0, allocated = 0;

        for (var i = 0; i < days.Count; i++)
        {
            var day = days[i];
            var consumption = (decimal)day.Difference;
            var before = BillCalculator.Calculate(running, tariff).EnergyCharge;
            running += consumption;
            var after = BillCalculator.Calculate(running, tariff).EnergyCharge;

            var cost = i == days.Count - 1
                ? billTotal - allocated
                : Math.Round((after - before + tariff.FixedCharge / days.Count) * (1 + tariff.TaxRate), 2, MidpointRounding.AwayFromZero);
            allocated += cost;

            result.Add(new BillDay
            {
                Id = Guid.NewGuid().ToString("N")[..12], BillId = billId, Date = day.Date,
                Reading = day.Reading, Consumption = (double)consumption, Cost = cost,
            });
        }
        return result;
    }
}
public record GenerationResult(string Month, int Created, int Skipped, int NoReadings);