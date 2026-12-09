using System.Security.Claims;
using System.Text.RegularExpressions;
using Mdms.Data;
using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Services;

public record PayRequest(string BillId, string Method, string? UpiId, string? CardNumber, string? CardExpiry, string? CardCvv, string? Bank);
public record PayOutcome(int StatusCode, object Body);

public class PaymentService(AppDbContext db, IPaymentGateway gateway, AuditService audit)
{
    public async Task<PayOutcome> PayAsync(ClaimsPrincipal user, PayRequest req)
    {
        var userId = user.FindFirstValue("sub") ?? "";
        var found = await db.Bills.AsNoTracking().FirstOrDefaultAsync(b => b.Id == req.BillId && b.UserId == userId);
        if (found is null) return new(404, new { code = "NOT_FOUND", message = "Bill not found." });
        if (found.Status == "Paid") return new(409, new { code = "ALREADY_PAID", message = "This bill is already paid." });

        var errors = Validate(req);
        if (errors.Count > 0) return new(400, new { code = "VALIDATION", message = "Check the payment details.", errors });

        // Claim the bill: only one request can move ProcessingAt from empty to now (stale claims expire after 2 minutes).
        var now = DateTime.UtcNow;
        var claimed = await db.Bills
            .Where(b => b.Id == req.BillId && b.Status != "Paid" && (b.ProcessingAt == null || b.ProcessingAt < now.AddMinutes(-2)))
            .ExecuteUpdateAsync(s => s.SetProperty(b => b.ProcessingAt, now));
        if (claimed == 0) return new(409, new { code = "IN_PROGRESS", message = "A payment for this bill is already in progress." });

        try
        {
            var bill = await db.Bills.FirstAsync(b => b.Id == req.BillId);
            var result = await gateway.ChargeAsync(new GatewayRequest(req.Method, req.UpiId, Digits(req.CardNumber), req.Bank), bill.Amount);

            var payment = new Payment
            {
                Id = "pay-" + Guid.NewGuid().ToString("N")[..12], BillId = bill.Id, UserId = userId, MeterId = bill.MeterId,
                Amount = bill.Amount, Method = req.Method, Reference = result.Reference, TransactionId = result.TransactionId,
                Status = result.Success ? "Success" : "Failed", FailureReason = result.FailureReason, CreatedAt = DateTime.UtcNow,
            };
            db.Payments.Add(payment);
            bill.ProcessingAt = null;

            if (result.Success)
            {
                bill.Status = "Paid";
                bill.PaidOn = DateOnly.FromDateTime(DateTime.UtcNow);
            }

            db.Notifications.Add(new AppNotification
            {
                Id = "n-" + Guid.NewGuid().ToString("N")[..12], UserId = userId, Type = "Billing", Read = false, CreatedAt = DateTime.UtcNow,
                Title = result.Success ? "Payment received" : "Payment failed",
                Message = result.Success
                    ? $"We received Rs {bill.Amount:0.00} for {bill.Month} (transaction {result.TransactionId})."
                    : $"Your payment of Rs {bill.Amount:0.00} for {bill.Month} did not go through. {result.FailureReason} You can try again.",
            });
            audit.Record(user, result.Success ? "Payment" : "Payment failed", $"Bill {bill.Month}: Rs {bill.Amount:0.00} via {req.Method} ({result.TransactionId})", result.Success ? "Success" : "Failed");

            await db.SaveChangesAsync();
            return new(200, new { status = payment.Status, message = result.Success ? "Payment successful." : result.FailureReason, payment });
        }
        catch (DbUpdateException)
        {
            // The unique index refused a second successful payment for this bill.
            db.ChangeTracker.Clear();
            await Release(req.BillId);
            return new(409, new { code = "ALREADY_PAID", message = "This bill is already paid." });
        }
        catch
        {
            await Release(req.BillId);
            throw;
        }
    }

    private Task<int> Release(string billId) =>
        db.Bills.Where(b => b.Id == billId).ExecuteUpdateAsync(s => s.SetProperty(b => b.ProcessingAt, (DateTime?)null));

    private static string Digits(string? value) => new((value ?? "").Where(char.IsDigit).ToArray());

    private static Dictionary<string, string> Validate(PayRequest r)
    {
        var errors = new Dictionary<string, string>();
        switch (r.Method)
        {
            case "UPI":
                if (!Regex.IsMatch(r.UpiId ?? "", @"^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$")) errors["upiId"] = "Enter a UPI id like name@bank.";
                break;
            case "Card":
                var number = Digits(r.CardNumber);
                if (number != MockPaymentGateway.SuccessCard && number != MockPaymentGateway.DeclinedCard)
                    errors["cardNumber"] = "Test mode: use 4242 4242 4242 4242 or 4000 0000 0000 0002. Never enter a real card.";
                var m = Regex.Match(r.CardExpiry ?? "", @"^(0[1-9]|1[0-2])/(\d{2})$");
                if (!m.Success) errors["cardExpiry"] = "Use MM/YY.";
                else if (new DateOnly(2000 + int.Parse(m.Groups[2].Value), int.Parse(m.Groups[1].Value), 1).AddMonths(1) <= DateOnly.FromDateTime(DateTime.UtcNow))
                    errors["cardExpiry"] = "This card has expired.";
                if (!Regex.IsMatch(r.CardCvv ?? "", @"^\d{3}$")) errors["cardCvv"] = "Enter the 3-digit code.";
                break;
            case "NetBanking":
                if (string.IsNullOrWhiteSpace(r.Bank) || r.Bank.Length > 60) errors["bank"] = "Choose a bank.";
                break;
            default:
                errors["method"] = "Choose UPI, Card or NetBanking.";
                break;
        }
        return errors;
    }
}