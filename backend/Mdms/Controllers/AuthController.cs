using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Mdms.Contracts;
using Mdms.Data;
using Mdms.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

[ApiController]
[Route("auth")]
public sealed class AuthController(AppDbContext db, IWebHostEnvironment environment) : ControllerBase
{
    private const int PasswordIterations = 210_000;
    private static readonly TimeSpan ResetLifetime = TimeSpan.FromMinutes(30);

    public sealed record LoginRequest(string Email, string Password, bool Remember = true);
    public sealed record PasswordRequest(string Password);
    public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
    public sealed record ForgotPasswordRequest(string Email);
    public sealed record ResetPasswordRequest(string Token, string Password);
    public sealed record LoginResponse(string Token, object User);

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrEmpty(request.Password))
            return BadRequest(new ValidationProblemDetails(new Dictionary<string, string[]> { ["credentials"] = ["Email and password are required."] }));
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.SingleOrDefaultAsync(x => x.Email.ToLower() == email, ct);
        if (user is null || user.Status != "Active" || !VerifyPassword(request.Password, user.PasswordSalt, user.PasswordHash))
            return Unauthorized(new { message = "Email or password is incorrect, or the account is unavailable." });

        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
        var session = new AuthSession
        {
            Id = $"session-{Guid.NewGuid():N}", UserId = user.Id,
            TokenHash = HashToken(token), CreatedAt = DateTime.UtcNow,
        };
        db.AuthSessions.Add(session);
        await db.SaveChangesAsync(ct);
        return Ok(new LoginResponse(token, ApiDtoMapper.Map(user)));
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me(CancellationToken ct)
    {
        var id = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id, ct);
        return user is null ? Unauthorized() : Ok(ApiDtoMapper.Map(user));
    }

    [Authorize]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        var sessionId = User.FindFirstValue("session_id");
        if (sessionId is not null)
        {
            var session = await db.AuthSessions.SingleOrDefaultAsync(x => x.Id == sessionId, ct);
            if (session is not null) { session.RevokedAt = DateTime.UtcNow; await db.SaveChangesAsync(ct); }
        }
        return NoContent();
    }

    [Authorize]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken ct)
    {
        if (!IsValidPassword(request.NewPassword)) return BadRequest(new { message = "Use at least 8 characters, including an uppercase letter and a number." });
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var user = await db.Users.SingleAsync(x => x.Id == userId, ct);
        if (!VerifyPassword(request.CurrentPassword, user.PasswordSalt, user.PasswordHash)) return BadRequest(new { message = "Current password is incorrect." });
        SetPassword(user, request.NewPassword);
        await AddAudit(user, "Changed password", "User", ct);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [AllowAnonymous]
    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request, CancellationToken ct)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (email.Length == 0 || !email.Contains('@')) return BadRequest(new { message = "Enter a valid email address." });
        var user = await db.Users.SingleOrDefaultAsync(x => x.Email.ToLower() == email && x.Status == "Active", ct);
        if (user is not null)
        {
            var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
            var now = DateTime.UtcNow;
            db.PasswordResetTokens.Add(new PasswordResetToken
            {
                Id = $"reset-{Guid.NewGuid():N}", TokenHash = HashToken(token), UserId = user.Id,
                CreatedAt = now, ExpiresAt = now.Add(ResetLifetime), Used = false,
            });
            var origin = "http://localhost:5173";
            var link = $"{origin.TrimEnd('/')}/reset-password/{token}";
            db.Mails.Add(new MailRecord
            {
                Id = $"mail-{Guid.NewGuid():N}", To = user.Email, Subject = "Reset your MDMS password",
                Body = $"Use this one-time link within 30 minutes to reset your password: {link}", Link = link, CreatedAt = now,
            });
            await db.SaveChangesAsync(ct);
        }
        // A neutral response avoids exposing whether an account exists.
        return Ok(new { message = "If an account exists for that email, a reset link has been sent.", mailPreviewAvailable = environment.IsDevelopment() });
    }

    [AllowAnonymous]
    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest request, CancellationToken ct)
    {
        if (!IsValidPassword(request.Password)) return BadRequest(new { message = "Use at least 8 characters, including an uppercase letter and a number." });
        var hash = HashToken(request.Token);
        var now = DateTime.UtcNow;
        var token = await db.PasswordResetTokens.SingleOrDefaultAsync(x => x.TokenHash == hash && !x.Used && x.ExpiresAt > now, ct);
        if (token is null) return BadRequest(new { message = "This reset link is invalid or expired. Request a new link." });
        var user = await db.Users.SingleOrDefaultAsync(x => x.Id == token.UserId && x.Status == "Active", ct);
        if (user is null) return BadRequest(new { message = "This reset link is invalid or expired. Request a new link." });
        SetPassword(user, request.Password);
        token.Used = true;
        await AddAudit(user, "Reset password", "User", ct);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    internal static bool IsValidPassword(string password) => password.Length >= 8 && password.Any(char.IsUpper) && password.Any(char.IsDigit);
    internal static bool VerifyPassword(string password, string salt, string expected)
    {
        if (string.IsNullOrEmpty(salt) || string.IsNullOrEmpty(expected)) return false;
        try
        {
            var saltBytes = Convert.FromBase64String(salt);
            var expectedBytes = Convert.FromBase64String(expected);
            var actual = Rfc2898DeriveBytes.Pbkdf2(password, saltBytes, PasswordIterations, HashAlgorithmName.SHA256, 32);
            return CryptographicOperations.FixedTimeEquals(actual, expectedBytes);
        }
        catch (FormatException) { return false; }
    }

    internal static void SetPassword(AppUser user, string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        user.PasswordSalt = Convert.ToBase64String(salt);
        user.PasswordHash = Convert.ToBase64String(Rfc2898DeriveBytes.Pbkdf2(password, salt, PasswordIterations, HashAlgorithmName.SHA256, 32));
    }

    internal static string HashToken(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    internal async Task AddAudit(AppUser actor, string action, string resource, CancellationToken ct)
    {
        db.AuditLogs.Add(new AuditLog
        {
            Id = $"audit-{Guid.NewGuid():N}", UserId = actor.Id, UserName = actor.Name,
            Action = action, Resource = resource, Status = "Success", Timestamp = DateTime.UtcNow,
        });
        await Task.CompletedTask;
    }
}
