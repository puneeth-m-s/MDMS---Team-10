using Mdms.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

[ApiController]
[Authorize]
[Route("auth")]
public class SessionPolicyController(AppDbContext db) : ControllerBase
{
    // GET /auth/session-policy: idle timeout and localisation settings from Enterprise settings.
    [HttpGet("session-policy")]
    public async Task<IActionResult> Get()
    {
        var s = await db.EnterpriseSettings.AsNoTracking().FirstOrDefaultAsync();
        return Ok(new
        {
            autoLogoutMinutes = s is { AutoLogoutMinutes: > 0 } ? s.AutoLogoutMinutes : 30,
            currency = string.IsNullOrWhiteSpace(s?.Currency) ? "INR" : s.Currency,
            timeZone = string.IsNullOrWhiteSpace(s?.TimeZone) ? "Asia/Kolkata" : s.TimeZone,
            language = string.IsNullOrWhiteSpace(s?.Language) ? "en" : s.Language,
        });
    }
}