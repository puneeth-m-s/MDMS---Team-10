using Mdms.Common;
using Mdms.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Mdms.Controllers;

public record IngestReadingsRequest(IReadOnlyList<IngestReadingItem>? Readings, IngestReadingItem? Reading);

[ApiController]
[Authorize(Roles = Roles.Enterprise + "," + Roles.ZoneAdmin)]
[Route("readings/ingest")]
public class ReadingsIngestController(ReadingIngestionService ingestion) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Ingest([FromBody] IngestReadingsRequest request)
    {
        var items = request.Readings is { Count: > 0 }
            ? request.Readings
            : request.Reading is not null
                ? [request.Reading]
                : [];

        if (items.Count == 0)
            return BadRequest(new { code = "VALIDATION", message = "Provide at least one reading." });
        if (items.Count > 200)
            return BadRequest(new { code = "VALIDATION", message = "Maximum 200 readings per request." });

        var result = await ingestion.IngestAsync(items);
        return Ok(result);
    }
}
