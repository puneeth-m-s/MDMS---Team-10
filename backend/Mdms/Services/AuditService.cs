using System.Security.Claims;
using Mdms.Data;
using Mdms.Models;

namespace Mdms.Services;

/// <summary>Adds an audit log row. The caller saves, so the log and the change are stored together.</summary>
public class AuditService(AppDbContext db)
{
    public void Record(ClaimsPrincipal user, string action, string resource, string status = "Success")
    {
        db.AuditLogs.Add(new AuditLog
        {
            Id = "log-" + Guid.NewGuid().ToString("N")[..12],
            Timestamp = DateTime.UtcNow,
            UserId = user.FindFirstValue("sub") ?? "",
            UserName = user.FindFirstValue("name") ?? "",
            Action = action,
            Resource = resource,
            Status = status,
        });
    }
}