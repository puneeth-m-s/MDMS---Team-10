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
    // GET /auth/session-policy: how many idle minutes before a user is signed out (set in Enterprise settings).
    [HttpGet("session-policy")]
    public async Task<IActionResult> Get()
    {
        var minutes = await db.EnterpriseSettings.Select(s => s.AutoLogoutMinutes).FirstOrDefaultAsync();
        return Ok(new { autoLogoutMinutes = minutes > 0 ? minutes : 30 });
    }
}