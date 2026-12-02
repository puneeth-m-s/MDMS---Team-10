using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Zone> Zones => Set<Zone>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<AuthSession> AuthSessions => Set<AuthSession>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<MailRecord> Mails => Set<MailRecord>();
    public DbSet<Meter> Meters => Set<Meter>();
    public DbSet<Bill> Bills => Set<Bill>();
    public DbSet<BillDay> BillDays => Set<BillDay>();
    public DbSet<ChartSeries> ChartSeries => Set<ChartSeries>();
    public DbSet<MeterReading> Readings => Set<MeterReading>();
    public DbSet<HourlyReading> HourlyReadings => Set<HourlyReading>();
    public DbSet<Alert> Alerts => Set<Alert>();
    public DbSet<AppNotification> Notifications => Set<AppNotification>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<ZoneSettings> ZoneSettings => Set<ZoneSettings>();
    public DbSet<EnterpriseSettings> EnterpriseSettings => Set<EnterpriseSettings>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        // Foreign keys. Zone.AdminId is deliberately NOT one: zones and users point at
        // each other, and a two-way link makes inserting the first row impossible.
        b.Entity<AppUser>().HasOne<Zone>().WithMany().HasForeignKey(u => u.ZoneId);
        b.Entity<AppUser>().HasIndex(u => u.Email).IsUnique();
        b.Entity<AuthSession>().HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId);
        b.Entity<AuthSession>().HasIndex(x => x.TokenHash).IsUnique();
        b.Entity<PasswordResetToken>().HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId);
        b.Entity<PasswordResetToken>().HasIndex(x => x.TokenHash).IsUnique();

        b.Entity<Meter>().HasOne<AppUser>().WithMany().HasForeignKey(m => m.OwnerId);
        b.Entity<Meter>().HasOne<Zone>().WithMany().HasForeignKey(m => m.ZoneId);

        b.Entity<Bill>().HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId);
        b.Entity<Bill>().HasOne<Meter>().WithMany().HasForeignKey(x => x.MeterId);

        b.Entity<BillDay>().HasOne<Bill>().WithMany().HasForeignKey(x => x.BillId);
        b.Entity<MeterReading>().HasOne<Meter>().WithMany().HasForeignKey(x => x.MeterId);
        b.Entity<HourlyReading>().HasOne<Meter>().WithMany().HasForeignKey(x => x.MeterId);

        b.Entity<Alert>().HasOne<Zone>().WithMany().HasForeignKey(x => x.ZoneId);
        b.Entity<Alert>().HasOne<Meter>().WithMany().HasForeignKey(x => x.MeterId);

        b.Entity<AppNotification>().HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId);
        b.Entity<ZoneSettings>().HasOne<Zone>().WithMany().HasForeignKey(x => x.ZoneId);
    }
}
