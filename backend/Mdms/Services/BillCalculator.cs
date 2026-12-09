namespace Mdms.Services;

public record TariffSlab(decimal? UpTo, decimal Rate); // UpTo = cumulative limit in units; null = no limit
public record TariffRates(IReadOnlyList<TariffSlab> Slabs, decimal FixedCharge, decimal TaxRate, decimal LateFee)
{
    // The official tariff from the project brief (Section 4). The one place these values are written.
    public static readonly TariffRates Official = new(
        [new TariffSlab(100, 3.50m), new TariffSlab(200, 4.80m), new TariffSlab(null, 6.00m)],
        FixedCharge: 50m, TaxRate: 0.05m, LateFee: 25m);
}

public record BillBreakdown(decimal Units, decimal EnergyCharge, decimal FixedCharge, decimal Tax, decimal LateFee, decimal Total);

public static class BillCalculator
{
    private static decimal Round2(decimal value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);

    public static BillBreakdown Calculate(decimal units, TariffRates tariff, bool overdue = false)
    {
        if (units < 0) units = 0;

        decimal energy = 0, previousLimit = 0;
        foreach (var slab in tariff.Slabs)
        {
            var limit = slab.UpTo ?? decimal.MaxValue;
            var inSlab = Math.Clamp(units - previousLimit, 0m, limit - previousLimit);
            energy += inSlab * slab.Rate;
            previousLimit = limit;
        }

        var beforeTax = energy + tariff.FixedCharge;
        var tax = beforeTax * tariff.TaxRate;
        var lateFee = overdue ? tariff.LateFee : 0m;

        // The total is rounded once, at the end, from the unrounded sum.
        return new BillBreakdown(units, Round2(energy), Round2(tariff.FixedCharge), Round2(tax), lateFee, Round2(beforeTax + tax + lateFee));
    }
}