using Mdms.Data;
using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Services;

public class NotificationDispatchService(AppDbContext db, IEmailSender emailSender)
{
    public async Task NotifyUserAsync(
        AppUser user,
        string title,
        string message,
        string type,
        ZoneSettings? zoneSettings = null)
    {
        var now = DateTime.UtcNow;
        db.Notifications.Add(new AppNotification
        {
            Id = "n-" + Guid.NewGuid().ToString("N")[..12],
            UserId = user.Id,
            Title = title,
            Message = message,
            Type = type,
            Read = false,
            CreatedAt = now,
        });

        var enterprise = await db.EnterpriseSettings.AsNoTracking().FirstOrDefaultAsync();
        var allowEmail = user.EmailNotifications
            && (enterprise?.EmailEnabled ?? true)
            && (zoneSettings?.EmailEnabled ?? true);
        var allowSms = user.SmsNotifications
            && (enterprise?.SmsEnabled ?? true)
            && (zoneSettings?.SmsEnabled ?? true);

        if (allowEmail && !string.IsNullOrWhiteSpace(user.Email))
        {
            var sent = await emailSender.SendAsync(user.Email, title, message);
            db.Messages.Add(new MessageLog
            {
                Id = "msg-" + Guid.NewGuid().ToString("N")[..12],
                UserId = user.Id,
                Recipient = user.Email,
                Channel = "Email",
                Content = $"{title}: {message}",
                Read = false,
                Sent = sent,
                CreatedAt = now,
            });
        }

        if (allowSms && !string.IsNullOrWhiteSpace(user.Phone))
        {
            db.Messages.Add(new MessageLog
            {
                Id = "msg-" + Guid.NewGuid().ToString("N")[..12],
                UserId = user.Id,
                Recipient = user.Phone,
                Channel = "SMS",
                Content = $"{title}: {message}",
                Read = false,
                Sent = true,
                CreatedAt = now,
            });
        }
    }
}
