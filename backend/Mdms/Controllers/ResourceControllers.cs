using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Mvc;

namespace Mdms.Controllers;

[Route("zones")]
public class ZonesController(IResourceReadService<Zone> resources) : ResourceController<Zone>(resources) { }

[Route("users")]
public class UsersController(IResourceReadService<AppUser> resources) : ResourceController<AppUser>(resources) { }

[Route("meters")]
public class MetersController(IResourceReadService<Meter> resources) : ResourceController<Meter>(resources) { }

[Route("bills")]
public class BillsController(IResourceReadService<Bill> resources) : ResourceController<Bill>(resources) { }

[Route("billDays")]
public class BillDaysController(IResourceReadService<BillDay> resources) : ResourceController<BillDay>(resources) { }

[Route("chartSeries")]
public class ChartSeriesController(IResourceReadService<ChartSeries> resources) : ResourceController<ChartSeries>(resources) { }

[Route("readings")]
public class ReadingsController(IResourceReadService<MeterReading> resources) : ResourceController<MeterReading>(resources) { }

[Route("hourlyReadings")]
public class HourlyReadingsController(IResourceReadService<HourlyReading> resources) : ResourceController<HourlyReading>(resources) { }

[Route("alerts")]
public class AlertsController(IResourceReadService<Alert> resources) : ResourceController<Alert>(resources) { }

[Route("notifications")]
public class NotificationsController(IResourceReadService<AppNotification> resources) : ResourceController<AppNotification>(resources) { }

[Route("auditLogs")]
public class AuditLogsController(IResourceReadService<AuditLog> resources) : ResourceController<AuditLog>(resources) { }

[Route("zoneSettings")]
public class ZoneSettingsController(IResourceReadService<ZoneSettings> resources) : ResourceController<ZoneSettings>(resources) { }

[Route("enterpriseSettings")]
public class EnterpriseSettingsController(IResourceReadService<EnterpriseSettings> resources) : ResourceController<EnterpriseSettings>(resources) { }
