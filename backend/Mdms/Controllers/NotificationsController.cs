using Mdms.Common;
using Mdms.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mdms.Data;
namespace Mdms.Controllers;

[Route("notifications")]
public class NotificationsController(AppDbContext db) : ResourceController<AppNotification>(db)
{
    protected override IQueryable<AppNotification> Scope(IQueryable<AppNotification> q, CurrentUser me) =>
        q.Where(n => n.UserId == me.Id);

    // Bell data: real unread count plus the latest few notifications.
    [HttpGet("summary")]
    public async Task<IActionResult> Summary()
    {
        var mine = Scope(Db.Notifications, Me);
        var unread = await mine.CountAsync(n => !n.Read);
        var items = await mine.OrderByDescending(n => n.CreatedAt).Take(8).ToListAsync();
        return Ok(new { unread, items });
    }

    [HttpPost("{id}/read")]
    public async Task<IActionResult> MarkRead(string id)
    {
        var notification = await Scope(Db.Notifications, Me).FirstOrDefaultAsync(n => n.Id == id);
        if (notification is null) return NotFound(new { code = "NOT_FOUND", message = "Notification not found." });
        if (!notification.Read)
        {
            notification.Read = true;
            await Db.SaveChangesAsync();
        }
        return NoContent();
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllRead()
    {
        var changed = await Scope(Db.Notifications, Me).Where(n => !n.Read)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.Read, true));
        return Ok(new { marked = changed });
    }
}