using Mdms.Common;
using Mdms.Data;
using Mdms.Models;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Mdms.Controllers;

[ApiController]
[Authorize(Roles = "end-user")]
[Route("billing/pay")]
public class PaymentController(PaymentService payments) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Pay(PayRequest request)
    {
        var outcome = await payments.PayAsync(User, request);
        return StatusCode(outcome.StatusCode, outcome.Body);
    }
}

// Read-only history: the scope follows the same meter rules as bills and readings.
[Route("payments")]
public class PaymentsController(AppDbContext db) : ResourceController<Payment>(db)
{
    protected override IQueryable<Payment> Scope(IQueryable<Payment> q, CurrentUser me)
    {
        var ids = VisibleMeterIds(me);
        return q.Where(p => ids.Contains(p.MeterId));
    }
}