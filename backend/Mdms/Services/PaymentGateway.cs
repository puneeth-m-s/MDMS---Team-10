namespace Mdms.Services;

public record GatewayRequest(string Method, string? UpiId, string? CardNumber, string? Bank);
public record GatewayResult(bool Success, string TransactionId, string Reference, string FailureReason);

public interface IPaymentGateway
{
    Task<GatewayResult> ChargeAsync(GatewayRequest request, decimal amount);
}

/// <summary>A test gateway. UPI ids starting with "fail", the card 4000 0000 0000 0002 and the bank "Test Bank (declines)" are declined.</summary>
public class MockPaymentGateway : IPaymentGateway
{
    public const string SuccessCard = "4242424242424242";
    public const string DeclinedCard = "4000000000000002";
    public const string DecliningBank = "Test Bank (declines)";

    public async Task<GatewayResult> ChargeAsync(GatewayRequest request, decimal amount)
    {
        await Task.Delay(800); // pretend to talk to a bank
        var txn = "TXN" + Guid.NewGuid().ToString("N")[..10].ToUpperInvariant();

        switch (request.Method)
        {
            case "UPI":
                var upi = request.UpiId ?? "";
                var masked = upi.Length > 2 ? upi[..2] + "***" + upi[upi.IndexOf('@')..] : upi;
                return upi.StartsWith("fail", StringComparison.OrdinalIgnoreCase)
                    ? new(false, txn, masked, "The UPI payment was declined by the bank.")
                    : new(true, txn, masked, "");
            case "Card":
                var number = request.CardNumber ?? "";
                var reference = "Card ending " + number[^4..];
                return number == DeclinedCard
                    ? new(false, txn, reference, "The card was declined.")
                    : new(true, txn, reference, "");
            default:
                var bank = request.Bank ?? "";
                return bank == DecliningBank
                    ? new(false, txn, bank, "Net banking was declined by the bank.")
                    : new(true, txn, bank, "");
        }
    }
}