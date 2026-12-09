using System.Text.RegularExpressions;
using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record UserInput(string? Name, string? Email, string? Phone);
public record CustomerImportRow(string? Name, string? Email, string? Phone);
public record CustomerImportInput(List<CustomerImportRow>? Rows);
[Route("users")]
public partial class UsersController(AppDbContext db, AuditService audit, IEmailSender mail, IConfiguration config)
    : ResourceController<AppUser>(db)
{
    private const string Both = Roles.ZoneAdmin + "," + Roles.Enterprise;

    protected override IQueryable<AppUser> Scope(IQueryable<AppUser> q, CurrentUser me) => me.Role switch
    {
        Roles.Enterprise => q,
        Roles.ZoneAdmin => q.Where(u => u.ZoneId == me.ZoneKey),
        Roles.EndUser => q.Where(u => u.Id == me.Id),
        _ => q.Where(_ => false),
    };

    // POST /users   { name, email, phone }   (adds a customer to the zone admin's own zone)
    [HttpPost]
    [Authorize(Roles = Roles.ZoneAdmin)]
    public async Task<IActionResult> Create(UserInput input)
    {
        var zone = Me.ZoneId is null ? null : await Db.Zones.FindAsync(Me.ZoneId);
        if (zone is null) return Forbid();

        var errors = await ValidateAsync(input, excludeId: null);
        if (!IsActive(zone.Status)) errors["zone"] = "Your zone is deactivated, so customers cannot be added.";
        
        if (errors.Count > 0) return Invalid(errors);

        var email = input.Email!.Trim().ToLowerInvariant();
        var password = Credentials.NewPassword();
        var user = new AppUser
        {
            Id = await NextCustomerIdAsync(),
            Name = input.Name!.Trim(),
            Email = email,
            Phone = input.Phone!.Trim(),
            Role = Roles.EndUser,
            ZoneId = zone.Id,
            Status = "Active",
            JoinedAt = DateOnly.FromDateTime(DateTime.UtcNow),
            MeterCount = 0,
            CreatedAt = DateTime.UtcNow,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
        };
        Db.Users.Add(user);
        // audit.Record(User, "Customer created", user.Id);
        audit.Record(User, "Customer created", Label(user));
        await Db.SaveChangesAsync();

        // The customer exists even if the mail server is down; the failure is written to the audit log.
        var loginUrl = (config["App:FrontendUrl"] ?? "http://localhost:5173") + "/login";
        var sent = await mail.SendAsync(user.Email, "Your MDMS account", Credentials.WelcomeBody(user.Name, user.Email, password, loginUrl));
        // audit.Record(User, "Credentials email sent", user.Id, sent ? "Success" : "Failed");
        audit.Record(User, "Credentials email sent", Label(user), sent ? "Success" : "Failed");
        await Db.SaveChangesAsync();

        return Created($"/users/{user.Id}", new { user.Id, user.Name, user.Email, emailSent = sent });
    }

    // PUT /users/customer-001   { name, email, phone }
    [HttpPut("{id}")]
    [Authorize(Roles = Both)]
    public async Task<IActionResult> Update(string id, UserInput input)
    {
        var user = await FindManageableAsync(id);
        if (user is null) return NotFound();

        var errors = await ValidateAsync(input, excludeId: user.Id);
        if (errors.Count > 0) return Invalid(errors);

        user.Name = input.Name!.Trim();
        user.Email = input.Email!.Trim().ToLowerInvariant();
        user.Phone = input.Phone!.Trim();

        // Meters keep a copy of the owner's name.
        var ownerMeters = await Db.Meters.Where(m => m.OwnerId == user.Id).ToListAsync();
        foreach (var meter in ownerMeters) meter.OwnerName = user.Name;
        // A zone keeps a copy of its admin's name.
        if (user.Role == Roles.ZoneAdmin)
            foreach (var zone in await Db.Zones.Where(z => z.AdminId == user.Id).ToListAsync()) zone.AdminName = user.Name;
        // audit.Record(User, "User updated", user.Id);
        audit.Record(User, "User updated", Label(user));
        await Db.SaveChangesAsync();
        return Ok(user);
    }

    [HttpPost("{id}/deactivate")]
    [Authorize(Roles = Both)]
    public Task<IActionResult> Deactivate(string id) => SetStatusAsync(id, activate: false);

    [HttpPost("{id}/activate")]
    [Authorize(Roles = Both)]
    public Task<IActionResult> Activate(string id) => SetStatusAsync(id, activate: true);

    private async Task<IActionResult> SetStatusAsync(string id, bool activate)
    {
        var user = await FindManageableAsync(id);
        if (user is null) return NotFound();

        if (user.Id == Me.Id)
            return BadRequest(new { code = "SELF", message = "You cannot change the status of your own account." });
        if (IsActive(user.Status) == activate)
            return Conflict(new { code = "NO_CHANGE", message = activate ? "This user is already active." : "This user is already deactivated." });

        var affectedMeters = 0;
        await using var tx = await Db.Database.BeginTransactionAsync();

        if (activate)
        {
            user.Status = "Active";
            user.DeactivatedAt = null;
            // audit.Record(User, "User activated", user.Id);
            audit.Record(User, "User activated", Label(user));
        }
        else
        {
            user.Status = "Deactivated";
            user.DeactivatedAt = DateTime.UtcNow;

            // A deactivated owner cannot have active meters.
            var meters = await Db.Meters.Where(m => m.OwnerId == user.Id && m.Status == "Active").ToListAsync();
            foreach (var meter in meters) meter.Status = "Deactivated";
            affectedMeters = meters.Count;
            // audit.Record(User, affectedMeters > 0 ? $"User deactivated ({affectedMeters} meters deactivated)" : "User deactivated", user.Id);
            audit.Record(User, affectedMeters > 0 ? $"User deactivated ({affectedMeters} meters deactivated)" : "User deactivated", Label(user));
        }
        await Db.SaveChangesAsync();

        if (user.Role == Roles.EndUser && user.ZoneId is not null)
        {
            var zone = await Db.Zones.FindAsync(user.ZoneId);
            if (zone is not null) zone.MeterCount = await Db.Meters.CountAsync(m => m.ZoneId == zone.Id && m.Status == "Active");
            user.MeterCount = await Db.Meters.CountAsync(m => m.OwnerId == user.Id && m.Status == "Active");
            await Db.SaveChangesAsync();
        }

        await tx.CommitAsync();
        return Ok(new { user.Id, user.Status, metersDeactivated = affectedMeters });
    }

        private sealed record CheckedCustomer(int Row, Dictionary<string, string> Errors, UserInput Input);

    // POST /users/import/validate   { rows: [{ name, email, phone }] }
    [HttpPost("import/validate")]
    [Authorize(Roles = Roles.ZoneAdmin)]
    public async Task<IActionResult> ImportValidate(CustomerImportInput input)
    {
        var zone = Me.ZoneId is null ? null : await Db.Zones.FindAsync(Me.ZoneId);
        if (zone is null) return Forbid();

        var (rows, problem) = await CheckImportAsync(input, zone);
        if (problem is not null) return BadRequest(new { code = "VALIDATION", message = problem });

        return Ok(new
        {
            total = rows.Count,
            valid = rows.Count(r => r.Errors.Count == 0),
            invalid = rows.Count(r => r.Errors.Count > 0),
            rows = rows.Select(r => new { row = r.Row, ok = r.Errors.Count == 0, errors = r.Errors }),
        });
    }

    // POST /users/import   (same body). Checks again, creates the valid customers and emails their logins.
    [HttpPost("import")]
    [Authorize(Roles = Roles.ZoneAdmin)]
    public async Task<IActionResult> Import(CustomerImportInput input)
    {
        var zone = Me.ZoneId is null ? null : await Db.Zones.FindAsync(Me.ZoneId);
        if (zone is null) return Forbid();

        var (rows, problem) = await CheckImportAsync(input, zone);
        if (problem is not null) return BadRequest(new { code = "VALIDATION", message = problem });

        var valid = rows.Where(r => r.Errors.Count == 0).ToList();
        if (valid.Count == 0) return BadRequest(new { code = "VALIDATION", message = "There are no valid rows to import." });

        var existingIds = await Db.Users.Where(u => u.Id.StartsWith("customer-")).Select(u => u.Id).ToListAsync();
        var max = existingIds.Select(id => int.TryParse(id["customer-".Length..], out var n) ? n : 0).DefaultIfEmpty(0).Max();

        var created = new List<(AppUser User, string Password)>();
        foreach (var row in valid)
        {
            var password = Credentials.NewPassword();
            var user = new AppUser
            {
                Id = $"customer-{++max:D3}",
                Name = row.Input.Name!.Trim(),
                Email = row.Input.Email!.Trim().ToLowerInvariant(),
                Phone = row.Input.Phone!.Trim(),
                Role = Roles.EndUser,
                ZoneId = zone.Id,
                Status = "Active",
                JoinedAt = DateOnly.FromDateTime(DateTime.UtcNow),
                MeterCount = 0,
                CreatedAt = DateTime.UtcNow,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
            };
            Db.Users.Add(user);
            audit.Record(User, "Customer created", Label(user));
            created.Add((user, password));
        }
        audit.Record(User, "Customers imported from CSV", $"{created.Count} customers");
        await Db.SaveChangesAsync();

        // The customers exist even if the mail server is down; failures are written to the audit log.
        var loginUrl = (config["App:FrontendUrl"] ?? "http://localhost:5173") + "/login";
        var emailsFailed = 0;
        foreach (var (user, password) in created)
        {
            var sent = await mail.SendAsync(user.Email, "Your MDMS account", Credentials.WelcomeBody(user.Name, user.Email, password, loginUrl));
            audit.Record(User, "Credentials email sent", Label(user), sent ? "Success" : "Failed");
            if (!sent) emailsFailed++;
        }
        await Db.SaveChangesAsync();

        return Ok(new { created = created.Count, skipped = rows.Count - created.Count, emailsFailed });
    }

    private async Task<(List<CheckedCustomer> Rows, string? Problem)> CheckImportAsync(CustomerImportInput input, Zone zone)
    {
        var rows = input.Rows ?? [];
        if (rows.Count == 0) return ([], "The file has no data rows.");
        if (rows.Count > 100) return ([], "Import 100 customers or fewer at a time.");
        if (!IsActive(zone.Status)) return ([], "Your zone is deactivated, so customers cannot be added.");

        var seen = new HashSet<string>();
        var results = new List<CheckedCustomer>();
        for (var i = 0; i < rows.Count; i++)
        {
            var userInput = new UserInput(rows[i].Name, rows[i].Email, rows[i].Phone);
            var errors = await ValidateAsync(userInput, excludeId: null);   // the same rules as the Add customer form

            var email = (rows[i].Email ?? "").Trim().ToLowerInvariant();
            if (email.Length > 0 && !seen.Add(email) && !errors.ContainsKey("email"))
                errors["email"] = "This email appears more than once in the file.";

            results.Add(new CheckedCustomer(i + 1, errors, userInput));
        }
        return (results, null);
    }

    /* ---------------- helpers ---------------- */

    private static bool IsActive(string status) => status.Equals("Active", StringComparison.OrdinalIgnoreCase);
    private static string Label(AppUser user) => $"{user.Name} ({user.Id})";

    private IActionResult Invalid(Dictionary<string, string> errors) =>
        BadRequest(new { code = "VALIDATION", message = "Please correct the highlighted fields.", errors });

    // The Enterprise can manage any user; a zone admin only the customers of their own zone.
    // private async Task<AppUser?> FindManageableAsync(string id)
    // {
    //     var user = await Scope(Db.Users, Me).FirstOrDefaultAsync(u => u.Id == id);
    //     if (user is null) return null;
    //     // if (Me.Role == Roles.ZoneAdmin && user.Role != Roles.EndUser) return null;
    //     if (user.Role == Roles.ZoneAdmin)
    //         foreach (var zone in await Db.Zones.Where(z => z.AdminId == user.Id).ToListAsync()) zone.AdminName = user.Name;
    //     return user;
    // }
    // The Enterprise can manage any user; a zone admin only the customers of their own zone.
    private async Task<AppUser?> FindManageableAsync(string id)
    {
        var user = await Scope(Db.Users, Me).FirstOrDefaultAsync(u => u.Id == id);
        if (user is null) return null;
        if (Me.Role == Roles.ZoneAdmin && user.Role != Roles.EndUser) return null;
        return user;
    }
    private async Task<Dictionary<string, string>> ValidateAsync(UserInput input, string? excludeId)
    {
        var errors = new Dictionary<string, string>();
        var name = input.Name?.Trim() ?? "";
        var email = input.Email?.Trim().ToLowerInvariant() ?? "";
        var phone = input.Phone?.Trim() ?? "";

        if (name.Length < 2) errors["name"] = "Enter the full name (at least 2 characters).";
        else if (name.Length > 80) errors["name"] = "Name must be 80 characters or fewer.";

        if (email.Length == 0) errors["email"] = "Email address is required.";
        else if (email.Length > 120 || !EmailPattern().IsMatch(email)) errors["email"] = "Enter a valid email address.";
        else if (await Db.Users.AnyAsync(u => u.Email.ToLower() == email && u.Id != excludeId))
            errors["email"] = "This email address is already in use.";

        if (phone.Length == 0) errors["phone"] = "Phone number is required.";
        else if (!PhonePattern().IsMatch(phone)) errors["phone"] = "Enter a valid phone number (10 to 15 digits).";

        return errors;
    }

    // customer-053 -> customer-054
    private async Task<string> NextCustomerIdAsync()
    {
        var ids = await Db.Users.Where(u => u.Id.StartsWith("customer-")).Select(u => u.Id).ToListAsync();
        var max = ids.Select(id => int.TryParse(id["customer-".Length..], out var n) ? n : 0).DefaultIfEmpty(0).Max();
        return $"customer-{max + 1:D3}";
    }

    [GeneratedRegex(@"^[^\s@]+@[^\s@]+\.[^\s@]+$")]
    private static partial Regex EmailPattern();

    [GeneratedRegex(@"^\+?[0-9 \-]{10,15}$")]
    private static partial Regex PhonePattern();
}