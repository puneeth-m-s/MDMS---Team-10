using Mdms.Models;
using Mdms.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record ProfileInput(string? Name, string? Phone);
public record PasswordInput(string? CurrentPassword, string? NewPassword);
public record NotificationInput(bool EmailEnabled, bool SmsEnabled);

[ApiController]
[Authorize]
[Route("profile")]
public class ProfileController : ControllerBase
{
    // Use the same DbContext class name that AuthController uses.
    private readonly AppDbContext _db;
    public ProfileController(AppDbContext db) => _db = db;

    private async Task<AppUser?> CurrentAsync()
    {
        var id = User.FindFirst("sub")?.Value;
        return id is null ? null : await _db.Users.FirstOrDefaultAsync(u => u.Id == id);
    }

    private static object Shape(AppUser u) => new
    {
        u.Id, u.Name, u.Email, u.Phone, u.Role, u.ZoneId,
        emailEnabled = u.EmailNotifications, smsEnabled = u.SmsNotifications
    };

    private IActionResult Invalid(Dictionary<string, string> errors) =>
        BadRequest(new { code = "VALIDATION", message = "Please correct the highlighted fields.", errors });

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var user = await CurrentAsync();
        return user is null ? Unauthorized() : Ok(Shape(user));
    }

    [HttpPut]
    public async Task<IActionResult> Update(ProfileInput input)
    {
        var user = await CurrentAsync();
        if (user is null) return Unauthorized();

        var name = (input.Name ?? "").Trim();
        var phone = (input.Phone ?? "").Trim();
        var errors = new Dictionary<string, string>();
        if (name.Length < 2) errors["name"] = "Enter your full name (at least 2 characters).";
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\+?[0-9 -]{10,15}$"))
            errors["phone"] = "Enter a valid phone number (10 to 15 digits).";
        if (errors.Count > 0) return Invalid(errors);

        if (name == user.Name && phone == user.Phone)
            return Conflict(new { code = "NO_CHANGE", message = "No changes to save." });

        user.Name = name;
        user.Phone = phone;

        // keep copies of the name in sync
        foreach (var m in await _db.Meters.Where(m => m.OwnerId == user.Id).ToListAsync()) m.OwnerName = name;
        foreach (var z in await _db.Zones.Where(z => z.AdminId == user.Id).ToListAsync()) z.AdminName = name;

        await _db.SaveChangesAsync();
        return Ok(Shape(user));
    }

    [HttpPut("password")]
    public async Task<IActionResult> ChangePassword(PasswordInput input)
    {
        var user = await CurrentAsync();
        if (user is null) return Unauthorized();

        var errors = new Dictionary<string, string>();
        var current = input.CurrentPassword ?? "";
        var next = input.NewPassword ?? "";

        if (!BCrypt.Net.BCrypt.Verify(current, user.PasswordHash))
            errors["currentPassword"] = "Current password is incorrect.";
        if (next.Length < 8 || !next.Any(char.IsUpper) || !next.Any(char.IsLower) || !next.Any(char.IsDigit))
            errors["newPassword"] = "Use at least 8 characters with an upper-case letter, a lower-case letter and a number.";
        else if (next == current)
            errors["newPassword"] = "The new password must be different from the current one.";
        if (errors.Count > 0) return Invalid(errors);

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(next);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Password changed." });
    }

    [HttpPut("notifications")]
    public async Task<IActionResult> Notifications(NotificationInput input)
    {
        var user = await CurrentAsync();
        if (user is null) return Unauthorized();
        user.EmailNotifications = input.EmailEnabled;
        user.SmsNotifications = input.SmsEnabled;
        await _db.SaveChangesAsync();
        return Ok(Shape(user));
    }
}