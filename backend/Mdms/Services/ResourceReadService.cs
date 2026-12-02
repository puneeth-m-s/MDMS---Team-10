using Mdms.Common;
using Mdms.Contracts;
using Mdms.Data;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Services;

public sealed class ResourceReadService<T>(AppDbContext db) : IResourceReadService<T> where T : class
{
    public async Task<ResourceListResult> ListAsync(IQueryCollection query, CancellationToken cancellationToken = default)
    {
        var result = await db.Set<T>().AsNoTracking().ToPagedResultAsync(query, cancellationToken);
        var rows = result.Rows.Select(ApiDtoMapper.Map).ToArray();
        var envelope = result.Envelope is null ? null : new PageEnvelope<object>
        {
            First = result.Envelope.First,
            Prev = result.Envelope.Prev,
            Next = result.Envelope.Next,
            Last = result.Envelope.Last,
            Pages = result.Envelope.Pages,
            Items = result.Envelope.Items,
            Data = rows.ToList(),
        };

        return new ResourceListResult(rows, result.Total, envelope);
    }

    public async Task<object?> GetByIdAsync(string id, CancellationToken cancellationToken = default)
    {
        var entity = await db.Set<T>().AsNoTracking()
            .SingleOrDefaultAsync(row => EF.Property<string>(row, "Id") == id, cancellationToken);
        return entity is null ? null : ApiDtoMapper.Map(entity);
    }
}
