using Mdms.Models;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Zone> Zones => Set<Zone>();
    public DbSet<AppUser> Users => Set<AppUser>();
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
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<MessageLog> Messages => Set<MessageLog>();
    protected override void OnModelCreating(ModelBuilder b)
    {
        // Foreign keys. Zone.AdminId is deliberately NOT one: zones and users point at
        // each other, and a two-way link makes inserting the first row impossible.
        b.Entity<AppUser>().HasOne<Zone>().WithMany().HasForeignKey(u => u.ZoneId);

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

        // One bill per meter per month: this is what makes generation idempotent, even if two requests race.
b.Entity<Bill>().HasIndex(x => new { x.MeterId, x.Month }).IsUnique();
b.Entity<Payment>().HasOne<Bill>().WithMany().HasForeignKey(x => x.BillId);
b.Entity<Payment>().Property(x => x.Amount).HasPrecision(12, 2);
// The database itself refuses a second successful payment for the same bill.
b.Entity<Payment>().HasIndex(x => x.BillId).IsUnique().HasFilter("\"Status\" = 'Success'");
foreach (var p in new[] { nameof(Bill.Units), nameof(Bill.EnergyCharge), nameof(Bill.FixedCharge), nameof(Bill.Tax), nameof(Bill.LateFee) })
    b.Entity<Bill>().Property(p).HasPrecision(12, 2);

        b.Entity<MeterReading>().HasIndex(x => new { x.MeterId, x.Date });
        b.Entity<MeterReading>().HasIndex(x => x.Date);
        b.Entity<HourlyReading>().HasIndex(x => new { x.MeterId, x.Timestamp });
        b.Entity<HourlyReading>().HasIndex(x => x.Timestamp);
    }
    
}