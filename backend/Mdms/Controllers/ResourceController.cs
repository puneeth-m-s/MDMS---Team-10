using Microsoft.EntityFrameworkCore;
using System.Globalization;
using Mdms.Common;
using Mdms.Data;
using Microsoft.AspNetCore.Mvc;

namespace Mdms.Controllers;

[ApiController]
public abstract class ResourceController<T>(AppDbContext db) : ControllerBase where T : class
{
    // GET /meters?_page=1&_per_page=8&_sort=-id&ownerName:contains=ana&status=Active
    [HttpGet]
    public async Task<IActionResult> List()
    {
        try
        {
            var result = await db.Set<T>().AsNoTracking().ToPagedResultAsync(Request.Query);
            Response.Headers["X-Total-Count"] = result.Total.ToString(CultureInfo.InvariantCulture);
            return result.Envelope is not null ? Ok(result.Envelope) : Ok(result.Rows);
        }
        catch (InvalidQueryException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    // GET /meters/MW-0001-1
    [HttpGet("{id}")]
    public async Task<ActionResult<T>> GetById(string id)
    {
        var entity = await db.Set<T>().FindAsync(id);
        if (entity is null) return NotFound();
        return entity;
    }
}