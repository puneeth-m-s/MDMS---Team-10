using Mdms.Models;

namespace Mdms.Contracts;

// API contracts intentionally mirror the read-only JSON shape consumed by the React client.
public sealed record ZoneDto(string Id, string Name, string Location, string Pincode, string Description, string AdminId, string Status, string AdminName, int MeterCount, double Latitude, double Longitude);
public sealed record UserDto(string Id, string Name, string Email, string Phone, string Role, string? ZoneId, string Status, DateOnly JoinedAt, int? MeterCount, DateTime CreatedAt, DateTime? DeactivatedAt, bool EmailNotifications, bool SmsNotifications);
public sealed record MeterDto(string Id, string OwnerId, string OwnerName, string ZoneId, string ZoneName, string Status, double LastReading, DateTime LastReadingAt, DateOnly InstalledDate, string TariffCategory, string Address);
public sealed record BillDto(string Id, string UserId, string MeterId, string Month, decimal Amount, DateOnly DueDate, string Status, DateOnly? PaidOn);
public sealed record BillDayDto(string Id, string BillId, DateOnly Date, double Reading, double Consumption, decimal Cost);
public sealed record ChartSeriesDto(string Id, string Scope, string ScopeId, string Range, string Period, double Value, double Previous, string? ZoneName);
public sealed record ReadingDto(string Id, string MeterId, DateOnly Date, double Reading, double Difference, string Notes);
public sealed record HourlyReadingDto(string Id, string MeterId, DateTime Timestamp, double Reading, double Consumption);
public sealed record AlertDto(string Id, string ZoneId, string ZoneName, string MeterId, string Title, string Severity, string Status, DateTime CreatedAt);
public sealed record NotificationDto(string Id, string UserId, string Title, string Message, string Type, bool Read, DateTime CreatedAt);
public sealed record AuditLogDto(string Id, DateTime Timestamp, string UserId, string UserName, string Action, string Resource, string Status);
public sealed record ZoneSettingsDto(string Id, string ZoneId, double HighConsumption, double LowConsumption, int AbnormalFrequencyHours, int InactiveMeterDays, bool EmailEnabled, bool SmsEnabled);
public sealed record EnterpriseSettingsDto(string Id, int DataRetentionYears, int AutoLogoutMinutes, int AuditRetentionYears, string TimeZone, string Language, string Currency, bool EmailEnabled, bool SmsEnabled);

public static class ApiDtoMapper
{
    public static object Map<T>(T entity) where T : class => entity switch
    {
        Zone x => new ZoneDto(x.Id, x.Name, x.Location, x.Pincode, x.Description, x.AdminId, x.Status, x.AdminName, x.MeterCount, x.Latitude, x.Longitude),
        AppUser x => new UserDto(x.Id, x.Name, x.Email, x.Phone, x.Role, x.ZoneId, x.Status, x.JoinedAt, x.MeterCount, x.CreatedAt, x.DeactivatedAt, x.EmailNotifications, x.SmsNotifications),
        Meter x => new MeterDto(x.Id, x.OwnerId, x.OwnerName, x.ZoneId, x.ZoneName, x.Status, x.LastReading, x.LastReadingAt, x.InstalledDate, x.TariffCategory, x.Address),
        Bill x => new BillDto(x.Id, x.UserId, x.MeterId, x.Month, x.Amount, x.DueDate, x.Status, x.PaidOn),
        BillDay x => new BillDayDto(x.Id, x.BillId, x.Date, x.Reading, x.Consumption, x.Cost),
        ChartSeries x => new ChartSeriesDto(x.Id, x.Scope, x.ScopeId, x.Range, x.Period, x.Value, x.Previous, x.ZoneName),
        MeterReading x => new ReadingDto(x.Id, x.MeterId, x.Date, x.Reading, x.Difference, x.Notes),
        HourlyReading x => new HourlyReadingDto(x.Id, x.MeterId, x.Timestamp, x.Reading, x.Consumption),
        Alert x => new AlertDto(x.Id, x.ZoneId, x.ZoneName, x.MeterId, x.Title, x.Severity, x.Status, x.CreatedAt),
        AppNotification x => new NotificationDto(x.Id, x.UserId, x.Title, x.Message, x.Type, x.Read, x.CreatedAt),
        AuditLog x => new AuditLogDto(x.Id, x.Timestamp, x.UserId, x.UserName, x.Action, x.Resource, x.Status),
        ZoneSettings x => new ZoneSettingsDto(x.Id, x.ZoneId, x.HighConsumption, x.LowConsumption, x.AbnormalFrequencyHours, x.InactiveMeterDays, x.EmailEnabled, x.SmsEnabled),
        EnterpriseSettings x => new EnterpriseSettingsDto(x.Id, x.DataRetentionYears, x.AutoLogoutMinutes, x.AuditRetentionYears, x.TimeZone, x.Language, x.Currency, x.EmailEnabled, x.SmsEnabled),
        _ => throw new InvalidOperationException($"No API DTO is registered for {typeof(T).Name}.")
    };
}
