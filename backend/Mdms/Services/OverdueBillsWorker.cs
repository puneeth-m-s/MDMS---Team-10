namespace Mdms.Services;

/// <summary>Checks for overdue bills when the API starts and then every hour.</summary>
public class OverdueBillsWorker(IServiceScopeFactory scopes, ILogger<OverdueBillsWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var billing = scope.ServiceProvider.GetRequiredService<BillingService>();
                var count = await billing.MarkOverdueAsync(DateOnly.FromDateTime(DateTime.UtcNow));
                if (count > 0) log.LogInformation("Marked {Count} bills overdue.", count);
            }
            catch (Exception ex)
            {
                log.LogError(ex, "Checking for overdue bills failed.");
            }
        } while (await timer.WaitForNextTickAsync(stop));
    }
}