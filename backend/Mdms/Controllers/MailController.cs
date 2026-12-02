using Mdms.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

[ApiController]
[AllowAnonymous]
[Route("mails")]
public sealed class MailController(AppDbContext db, IWebHostEnvironment environment) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        if (!environment.IsDevelopment()) return NotFound();
        var mails = await db.Mails.AsNoTracking().OrderByDescending(x => x.CreatedAt).ToListAsync(ct);
        return Ok(mails);
    }
}