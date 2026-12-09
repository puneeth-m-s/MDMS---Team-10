using System.Security.Claims;
using System.Text;
using Mdms.Data;
using Mdms.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Mdms.Controllers;

public record LoginRequest(string? Email, string? Password);
public record SessionUser(string Id, string Name, string Email, string Role, string? ZoneId);
public record LoginResponse(string Token, DateTime ExpiresAt, SessionUser User);

[ApiController]
[Route("auth")]
public class AuthController(AppDbContext db, IConfiguration config) : ControllerBase
{
    // POST /auth/login   { "email": "...", "password": "..." }
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var email = request.Email?.Trim().ToLowerInvariant() ?? "";
        var password = request.Password ?? "";
        if (email.Length == 0 || password.Length == 0)
            return BadRequest(new { code = "MISSING_FIELDS", message = "Enter your email and password." });

        var user = await db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);
        if (user is null)
            return Unauthorized(new { code = "UNKNOWN_EMAIL", message = "No account uses this email." });

        if (user.PasswordHash.Length == 0 || !BCrypt.Net.BCrypt.Verify(password, user.PasswordHash))
            return Unauthorized(new { code = "WRONG_PASSWORD", message = "The password is incorrect." });

        // Checked after the password, so only the real owner learns the account is deactivated.
        if (!IsActive(user))
            return Unauthorized(new { code = "DEACTIVATED", message = "This account has been deactivated. Contact your administrator." });

        var (token, expires) = CreateToken(user);
        return Ok(new LoginResponse(token, expires, ToSessionUser(user)));
    }

    // GET /auth/me   (header: Authorization: Bearer <token>)
    // The frontend calls this on page refresh to restore the session.
    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var id = User.FindFirstValue("sub");
        var user = id is null ? null : await db.Users.FindAsync(id);
        if (user is null || !IsActive(user)) return Unauthorized();
        return Ok(ToSessionUser(user));
    }

    private static bool IsActive(AppUser user) =>
        user.Status.Equals("Active", StringComparison.OrdinalIgnoreCase);

    private static SessionUser ToSessionUser(AppUser u) => new(u.Id, u.Name, u.Email, u.Role, u.ZoneId);

    private (string Token, DateTime Expires) CreateToken(AppUser user)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(config["Jwt:Key"]!));
        var expires = DateTime.UtcNow.AddMinutes(config.GetValue("Jwt:ExpiresMinutes", 60));

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id),
            new("role", user.Role),
            new("name", user.Name),
        };
        // Used in 3.2 so a zone admin only ever gets their own zone's data.
        if (user.ZoneId is not null) claims.Add(new Claim("zoneId", user.ZoneId));

        var descriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            Issuer = config["Jwt:Issuer"],
            Audience = config["Jwt:Audience"],
            Expires = expires,
            SigningCredentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256),
        };
        return (new JsonWebTokenHandler().CreateToken(descriptor), expires);
    }
}