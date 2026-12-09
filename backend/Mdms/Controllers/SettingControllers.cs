using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

public record ZoneSettingsInput(double? HighConsumption, double? LowConsumption, int? AbnormalFrequencyHours, int? InactiveMeterDays, bool? EmailEnabled, bool? SmsEnabled);

public record EnterpriseSettingsInput(int? DataRetentionYears, int? AutoLogoutMinutes, int? AuditRetentionYears, string? TimeZone, string? Language, string? Currency, bool? EmailEnabled, bool? SmsEnabled);

[Route("zoneSettings")]
public class ZoneSettingsController(AppDbContext db, AuditService audit) : ResourceController<ZoneSettings>(db)
{
    protected override IQueryable<ZoneSettings> Scope(IQueryable<ZoneSettings> q, CurrentUser me) => me.Role switch
    {
        Roles.Enterprise => q,
        Roles.ZoneAdmin => q.Where(s => s.ZoneId == me.ZoneKey),
        _ => q.Where(_ => false),
    };

    // PUT /zoneSettings/settings-zone-mangalore
    [HttpPut("{id}")]
    [Authorize(Roles = Roles.ZoneAdmin)]
    public async Task<IActionResult> Update(string id, ZoneSettingsInput input)
    {
        var settings = await Scope(Db.ZoneSettings, Me).FirstOrDefaultAsync(s => s.Id == id);
        if (settings is null) return NotFound();

        var errors = new Dictionary<string, string>();
        if (input.HighConsumption is null or <= 0 or > 100000) errors["highConsumption"] = "Enter a value above 0 (up to 100000).";
        if (input.LowConsumption is null or <= 0 or > 100000) errors["lowConsumption"] = "Enter a value above 0 (up to 100000).";
        if (!errors.ContainsKey("highConsumption") && !errors.ContainsKey("lowConsumption") && input.HighConsumption <= input.LowConsumption)
            errors["highConsumption"] = "High consumption must be above low consumption.";
        if (input.AbnormalFrequencyHours is null or < 1 or > 720) errors["abnormalFrequencyHours"] = "Enter a whole number of hours between 1 and 720.";
        if (input.InactiveMeterDays is null or < 1 or > 365) errors["inactiveMeterDays"] = "Enter a whole number of days between 1 and 365.";
        if (input.EmailEnabled is null) errors["emailEnabled"] = "Choose on or off.";
        if (input.SmsEnabled is null) errors["smsEnabled"] = "Choose on or off.";
        if (errors.Count > 0)
            return BadRequest(new { code = "VALIDATION", message = "Please correct the highlighted fields.", errors });

        settings.HighConsumption = input.HighConsumption!.Value;
        settings.LowConsumption = input.LowConsumption!.Value;
        settings.AbnormalFrequencyHours = input.AbnormalFrequencyHours!.Value;
        settings.InactiveMeterDays = input.InactiveMeterDays!.Value;
        settings.EmailEnabled = input.EmailEnabled!.Value;
        settings.SmsEnabled = input.SmsEnabled!.Value;

        var zone = await Db.Zones.FindAsync(settings.ZoneId);
        audit.Record(User, "Zone settings updated", zone is null ? settings.ZoneId : $"{zone.Name} ({zone.Id})");
        await Db.SaveChangesAsync();
        return Ok(settings);
    }
}

// Every signed-in role may read these (the auto-logout timer, language, currency). Only the Enterprise may save.
[Route("enterpriseSettings")]
public class EnterpriseSettingsController(AppDbContext db, AuditService audit) : ResourceController<EnterpriseSettings>(db)
{
    protected override IQueryable<EnterpriseSettings> Scope(IQueryable<EnterpriseSettings> q, CurrentUser me) => q;

    // PUT /enterpriseSettings/enterprise-default
    [HttpPut("{id}")]
    [Authorize(Roles = Roles.Enterprise)]
    public async Task<IActionResult> Update(string id, EnterpriseSettingsInput input)
    {
        var settings = await Db.EnterpriseSettings.FirstOrDefaultAsync(s => s.Id == id);
        if (settings is null) return NotFound();

        var errors = new Dictionary<string, string>();
        if (input.DataRetentionYears is null or < 1 or > 50) errors["dataRetentionYears"] = "Enter a whole number of years between 1 and 50.";
        if (input.AutoLogoutMinutes is null or < 1 or > 1440) errors["autoLogoutMinutes"] = "Enter a whole number of minutes between 1 and 1440.";
        if (input.AuditRetentionYears is null or < 1 or > 50) errors["auditRetentionYears"] = "Enter a whole number of years between 1 and 50.";
        var timeZone = input.TimeZone?.Trim() ?? "";
        var language = input.Language?.Trim() ?? "";
        var currency = (input.Currency?.Trim() ?? "").ToUpperInvariant();
        if (timeZone.Length == 0 || timeZone.Length > 60 || !TimeZoneInfo.TryFindSystemTimeZoneById(timeZone, out _))
            errors["timeZone"] = "Enter a valid IANA time zone (e.g. Asia/Kolkata).";
        if (language.Length == 0 || language.Length > 30) errors["language"] = "Enter a language (up to 30 characters).";
        if (!System.Text.RegularExpressions.Regex.IsMatch(currency, "^[A-Z]{3}$"))
            errors["currency"] = "Enter a valid 3-letter ISO currency code (e.g. INR, USD, EUR).";
        if (input.EmailEnabled is null) errors["emailEnabled"] = "Choose on or off.";
        if (input.SmsEnabled is null) errors["smsEnabled"] = "Choose on or off.";
        if (errors.Count > 0)
            return BadRequest(new { code = "VALIDATION", message = "Please correct the highlighted fields.", errors });

        settings.DataRetentionYears = input.DataRetentionYears!.Value;
        settings.AutoLogoutMinutes = input.AutoLogoutMinutes!.Value;
        settings.AuditRetentionYears = input.AuditRetentionYears!.Value;
        settings.TimeZone = timeZone;
        settings.Language = language;
        settings.Currency = currency;
        settings.EmailEnabled = input.EmailEnabled!.Value;
        settings.SmsEnabled = input.SmsEnabled!.Value;

        audit.Record(User, "Organisation settings updated", "Enterprise settings");
        await Db.SaveChangesAsync();
        return Ok(settings);
    }
}