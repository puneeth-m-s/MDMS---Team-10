namespace Mdms.Services;

public class AlertMonitorWorker(IServiceScopeFactory scopes, ILogger<AlertMonitorWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(60), stoppingToken);
                using var scope = scopes.CreateScope();
                var engine = scope.ServiceProvider.GetRequiredService<AlertEngineService>();
                var created = await engine.EvaluateGapsAsync();
                if (created > 0) logger.LogInformation("Alert monitor created {Count} gap/inactivity alerts.", created);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Alert monitor tick failed.");
            }
        }
    }
}
