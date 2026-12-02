using System.Globalization;
using Mdms.Common;
using Mdms.Services;
using Microsoft.AspNetCore.Mvc;

namespace Mdms.Controllers;

[ApiController]
public abstract class ResourceController<T>(IResourceReadService<T> resources) : ControllerBase where T : class
{
    // GET /meters?_page=1&_per_page=8&_sort=-id&ownerName:contains=ana&status=Active
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken)
    {
        try
        {
            var result = await resources.ListAsync(Request.Query, cancellationToken);
            Response.Headers["X-Total-Count"] = result.Total.ToString(CultureInfo.InvariantCulture);
            return result.Envelope is not null ? Ok(result.Envelope) : Ok(result.Rows);
        }
        catch (InvalidQueryException ex)
        {
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Invalid query parameters", detail: ex.Message);
        }
    }

    // GET /meters/MW-0001-1
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(string id, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(id) || id.Length > 128)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Invalid resource id", detail: "The id must be between 1 and 128 characters.");

        var dto = await resources.GetByIdAsync(id, cancellationToken);
        if (dto is null)
            return Problem(statusCode: StatusCodes.Status404NotFound, title: "Resource not found", detail: $"No {typeof(T).Name} record exists with id '{id}'.");
        return Ok(dto);
    }
}
