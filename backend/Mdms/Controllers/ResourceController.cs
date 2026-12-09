using System.Globalization;
using Mdms.Common;
using Mdms.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Controllers;

[ApiController]
[Authorize] // no token, no data (401)
public abstract class ResourceController<T>(AppDbContext db) : ControllerBase where T : class
{
    protected AppDbContext Db => db;
    protected CurrentUser Me => User.ToCurrentUser();

    /// <summary>Each table says which rows the logged-in user may see.</summary>
    protected abstract IQueryable<T> Scope(IQueryable<T> rows, CurrentUser me);

    // Ids of the meters this user may see. Bills, readings and alerts are limited through it.
    protected IQueryable<string> VisibleMeterIds(CurrentUser me) => me.Role switch
    {
        Roles.Enterprise => Db.Meters.Select(m => m.Id),
        Roles.ZoneAdmin => Db.Meters.Where(m => m.ZoneId == me.ZoneKey).Select(m => m.Id),
        Roles.EndUser => Db.Meters.Where(m => m.OwnerId == me.Id).Select(m => m.Id),
        _ => Db.Meters.Where(_ => false).Select(m => m.Id),
    };

    // GET /meters?_page=1&_per_page=8&_sort=-id&ownerName:contains=ana&status=Active
    [HttpGet]
    public async Task<IActionResult> List()
    {
        try
        {
            var rows = Scope(Db.Set<T>().AsNoTracking(), Me);
            var result = await rows.ToPagedResultAsync(Request.Query);
            Response.Headers["X-Total-Count"] = result.Total.ToString(CultureInfo.InvariantCulture);
            return result.Envelope is not null ? Ok(result.Envelope) : Ok(result.Rows);
        }
        catch (InvalidQueryException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    // GET /meters/MW-0001-1  (404 when it exists but belongs to someone else)
    [HttpGet("{id}")]
    public async Task<ActionResult<T>> GetById(string id)
    {
        var rows = Scope(Db.Set<T>().AsNoTracking(), Me);
        var entity = await rows.FirstOrDefaultAsync(e => EF.Property<string>(e, "Id") == id);
        if (entity is null) return NotFound();
        return entity;
    }
}