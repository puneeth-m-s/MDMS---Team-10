using System.Security.Claims;

namespace Mdms.Common;

public static class Roles
{
    public const string EndUser = "end-user";
    public const string ZoneAdmin = "zone-admin";
    public const string Enterprise = "enterprise";
}

/// <summary>The logged-in user, read from the token on every request (never from the URL).</summary>
public record CurrentUser(string Id, string Role, string? ZoneId)
{
    // A zone admin without a zone must match nothing, never "everything".
    public string ZoneKey => ZoneId ?? "__no-zone__";
}

public static class ClaimsExtensions
{
    public static CurrentUser ToCurrentUser(this ClaimsPrincipal principal) => new(
        principal.FindFirstValue("sub") ?? "",
        principal.FindFirstValue("role") ?? "",
        principal.FindFirstValue("zoneId"));
}