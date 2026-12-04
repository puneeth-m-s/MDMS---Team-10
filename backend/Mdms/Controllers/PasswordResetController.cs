using System.Security.Cryptography;
using System.Text;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mdms.Data;

namespace Mdms.Controllers;

public record ForgotInput(string? Email);
public record ResetInput(string? Token, string? NewPassword);

[ApiController]
[AllowAnonymous]
[Route("auth")]
public class PasswordResetController : ControllerBase
{
    private readonly AppDbContext _db;           // same DbContext class as AuthController
    private readonly IEmailSender _email;
    private readonly IConfiguration _config;

    public PasswordResetController(AppDbContext db, IEmailSender email, IConfiguration config)
    {
        _db = db; _email = email; _config = config;
    }

    private static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    [HttpPost("forgot")]
    public async Task<IActionResult> Forgot(ForgotInput input)
    {
        var email = (input.Email ?? "").Trim().ToLowerInvariant();
        var user = email.Length == 0 ? null : await _db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);

        if (user is not null && user.Status == "Active")
        {
            // var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).Replace('+', '-').Replace('/', '_').TrimEnd('=');
            var token = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
            user.ResetTokenHash = Hash(token);
            user.ResetTokenExpiresAt = DateTime.UtcNow.AddMinutes(30);
            await _db.SaveChangesAsync();

            var link = $"{_config["App:FrontendUrl"]}/reset-password/{token}";
            var body = $"Hello {user.Name},\n\nWe received a request to reset your MDMS password.\n" +
                       $"Open this link within 30 minutes to choose a new one:\n\n{link}\n\n" +
                       "If you did not ask for this, you can ignore this email. Your password stays the same.";
            try { await _email.SendAsync(user.Email, "Reset your MDMS password", body); }
            catch { /* never reveal failures: the response must look the same */ }
        }

        return Ok(new { message = "If that email is registered, a reset link has been sent." });
    }

    [HttpPost("reset")]
    public async Task<IActionResult> Reset(ResetInput input)
    {
        var next = input.NewPassword ?? "";
        if (next.Length < 8 || !next.Any(char.IsUpper) || !next.Any(char.IsLower) || !next.Any(char.IsDigit))
            return BadRequest(new
            {
                code = "VALIDATION",
                message = "Please correct the highlighted fields.",
                errors = new Dictionary<string, string> { ["newPassword"] = "Use at least 8 characters with an upper-case letter, a lower-case letter and a number." }
            });

        var hash = string.IsNullOrWhiteSpace(input.Token) ? null : Hash(input.Token);
        var user = hash is null ? null : await _db.Users.FirstOrDefaultAsync(u =>
            u.ResetTokenHash == hash && u.ResetTokenExpiresAt > DateTime.UtcNow);

        if (user is null || user.Status != "Active")
            return BadRequest(new { code = "INVALID_TOKEN", message = "This reset link is invalid or has expired." });

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(next);
        user.ResetTokenHash = null;            // one-time use
        user.ResetTokenExpiresAt = null;
        await _db.SaveChangesAsync();
        return Ok(new { message = "Password updated. You can sign in now." });
    }
}