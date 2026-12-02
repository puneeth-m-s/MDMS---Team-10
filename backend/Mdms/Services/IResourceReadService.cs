using Mdms.Common;

namespace Mdms.Services;

public sealed record ResourceListResult(IReadOnlyList<object> Rows, int Total, PageEnvelope<object>? Envelope);

public interface IResourceReadService<T> where T : class
{
    Task<ResourceListResult> ListAsync(IQueryCollection query, CancellationToken cancellationToken = default);
    Task<object?> GetByIdAsync(string id, CancellationToken cancellationToken = default);
}
