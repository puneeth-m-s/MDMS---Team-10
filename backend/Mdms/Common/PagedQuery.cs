using System.Globalization;
using System.Linq.Expressions;
using System.Reflection;
using Microsoft.EntityFrameworkCore;

namespace Mdms.Common;

/// <summary>Thrown when the URL has a filter value the API cannot understand (becomes a 400 response).</summary>
public class InvalidQueryException(string message) : Exception(message)
{
}

/// <summary>The page object JSON Server 1.0 returns when you ask for _page / _per_page.</summary>
public class PageEnvelope<T>
{
    public int First { get; set; } = 1;
    public int? Prev { get; set; }
    public int? Next { get; set; }
    public int Last { get; set; }
    public int Pages { get; set; }
    public int Items { get; set; }   // total rows that match
    public List<T> Data { get; set; } = [];
}

public class PagedResult<T>
{
    public List<T> Rows { get; init; } = [];
    public int Total { get; init; }
    public PageEnvelope<T>? Envelope { get; init; }
}

/// <summary>
/// Gives any table the URL options the frontend uses (JSON Server style):
///   ?_page=1&_per_page=8      paging, answered with { first, prev, next, last, pages, items, data }
///   ?_page=1&_limit=8         old-style paging, answered with a plain array
///   ?_sort=-month,id          sorting ("-" = descending; or use _sort=month&_order=desc)
///   ?status=Active            exact filter (repeat the key for "any of")
///   ?name:contains=ana        operators: :contains :startsWith :endsWith :gte :lte :gt :lt :ne :eq :in
///   ?dueDate_gte=2026-12-01   the same operators with an underscore
///   ?q=pune                   search in every text column
/// Unknown field names and invalid values are rejected with a 400 response.
/// The total number of matching rows is always sent in the X-Total-Count header too.
/// </summary>
public static class PagedQuery
{
    private static readonly HashSet<string> Reserved = new(StringComparer.OrdinalIgnoreCase)
        { "_page", "_per_page", "_limit", "_sort", "_order", "q" };

    private static readonly string[] Operators =
        ["gte", "lte", "gt", "lt", "ne", "eq", "like", "contains", "startswith", "endswith", "in"];

    public const int MaxLimit = 1000;

    private static readonly MethodInfo ToLowerMethod = typeof(string).GetMethod(nameof(string.ToLower), Type.EmptyTypes)!;
    private static readonly MethodInfo ContainsMethod = typeof(string).GetMethod(nameof(string.Contains), [typeof(string)])!;
    private static readonly MethodInfo StartsWithMethod = typeof(string).GetMethod(nameof(string.StartsWith), [typeof(string)])!;
    private static readonly MethodInfo EndsWithMethod = typeof(string).GetMethod(nameof(string.EndsWith), [typeof(string)])!;

    public static async Task<PagedResult<T>> ToPagedResultAsync<T>(this IQueryable<T> source, IQueryCollection query, CancellationToken cancellationToken = default)
        where T : class
    {
        // Only plain columns can be filtered or sorted.
        var props = typeof(T).GetProperties(BindingFlags.Public | BindingFlags.Instance)
            .Where(p => IsSimple(p.PropertyType))
            .ToDictionary(p => p.Name, StringComparer.OrdinalIgnoreCase);

        // 1. Filters
        foreach (var (key, rawValues) in query)
        {
            if (Reserved.Contains(key)) continue;
            var (name, op) = SplitKey(key, props);
            if (!props.TryGetValue(name, out var prop)) throw Bad(key);

            var values = rawValues.Where(v => !string.IsNullOrEmpty(v)).Select(v => v!).ToArray();
            if (op == "in")
            {
                values = values
                    .SelectMany(v => v.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                    .ToArray();
            }
            if (values.Length == 0) continue;
            source = source.Where(BuildFilter<T>(prop, op, values, key));
        }

        // 2. Search in every text column
        var search = query["q"].ToString().Trim();
        if (search.Length > 0)
        {
            var x = Expression.Parameter(typeof(T), "x");
            Expression? body = null;
            foreach (var p in props.Values.Where(p => p.PropertyType == typeof(string)))
            {
                var clause = TextOp(Expression.Property(x, p), search, ContainsMethod);
                body = body is null ? clause : Expression.OrElse(body, clause);
            }
            if (body is not null) source = source.Where(Expression.Lambda<Func<T, bool>>(body, x));
        }

        // 3. Total number of matching rows (before paging)
        var total = await source.CountAsync(cancellationToken);

        // 4. Sorting (then by Id, so pages never overlap)
        var sortFields = query["_sort"].ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var orders = query["_order"].ToString().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (orders.Length > 0 && (sortFields.Length == 0 || orders.Length > sortFields.Length || orders.Any(order => !order.Equals("asc", StringComparison.OrdinalIgnoreCase) && !order.Equals("desc", StringComparison.OrdinalIgnoreCase))))
            throw Bad("_order");
        var isOrdered = false;
        for (var i = 0; i < sortFields.Length; i++)
        {
            var field = sortFields[i];
            var desc = field.StartsWith('-');
            if (desc) field = field[1..];
            if (i < orders.Length && orders[i].Equals("desc", StringComparison.OrdinalIgnoreCase)) desc = true;
            if (!props.TryGetValue(field, out var sortProp)) throw Bad("_sort");

            source = AddOrder(source, sortProp, desc, isOrdered);
            isOrdered = true;
        }
        var sortedById = sortFields.Any(f => f.TrimStart('-').Equals("id", StringComparison.OrdinalIgnoreCase));
        if (!sortedById && props.TryGetValue("Id", out var idProp))
        {
            source = AddOrder(source, idProp, false, isOrdered);
        }

        // 5. Paging
        var wantsEnvelope = query.ContainsKey("_per_page") || (query.ContainsKey("_page") && !query.ContainsKey("_limit"));
        if (wantsEnvelope)
        {
            var perPage = ParseBoundedInt(query["_per_page"].ToString(), 10, 1, MaxLimit, "_per_page");
            var page = ParseBoundedInt(query["_page"].ToString(), 1, 1, int.MaxValue / perPage, "_page");
            var rows = await source.Skip((page - 1) * perPage).Take(perPage).ToListAsync(cancellationToken);
            var pages = (int)Math.Ceiling(total / (double)perPage);

            return new PagedResult<T>
            {
                Rows = rows,
                Total = total,
                Envelope = new PageEnvelope<T>
                {
                    First = 1,
                    Prev = page > 1 ? page - 1 : null,
                    Next = page < pages ? page + 1 : null,
                    Last = pages,
                    Pages = pages,
                    Items = total,
                    Data = rows,
                },
            };
        }

        if (query.ContainsKey("_limit"))
        {
            var limit = ParseBoundedInt(query["_limit"].ToString(), 10, 1, MaxLimit, "_limit");
            source = source.Take(limit);
        }

        return new PagedResult<T> { Rows = await source.ToListAsync(cancellationToken), Total = total };
    }

    /* ---------------- helpers ---------------- */

    private static bool IsSimple(Type type)
    {
        var t = Nullable.GetUnderlyingType(type) ?? type;
        return t.IsPrimitive || t == typeof(string) || t == typeof(decimal) || t == typeof(DateOnly) || t == typeof(DateTime);
    }

    private static int ParseBoundedInt(string text, int fallback, int minimum, int maximum, string key)
    {
        if (string.IsNullOrWhiteSpace(text)) return fallback;
        if (!int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var value) || value < minimum || value > maximum)
            throw Bad(key);
        return value;
    }

    private static InvalidQueryException Bad(string key) => new($"Invalid filter '{key}'.");

    // "name:contains" -> ("name", "contains"); "dueDate_gte" -> ("dueDate", "gte"); a plain column -> (name, "eq")
    private static (string Name, string Op) SplitKey(string key, Dictionary<string, PropertyInfo> props)
    {
        if (props.ContainsKey(key)) return (key, "eq");

        var colon = key.LastIndexOf(':');
        if (colon > 0)
        {
            var op = key[(colon + 1)..].ToLowerInvariant();
            if (Operators.Contains(op)) return (key[..colon], op);
        }

        foreach (var op in Operators)
        {
            var suffix = "_" + op;
            if (key.EndsWith(suffix, StringComparison.OrdinalIgnoreCase)) return (key[..^suffix.Length], op);
        }
        return (key, "eq");
    }

    private static Expression TextOp(Expression member, string text, MethodInfo method) =>
        Expression.Call(
            Expression.Call(member, ToLowerMethod),
            method,
            Expression.Constant(text.ToLowerInvariant()));

    private static Expression<Func<T, bool>> BuildFilter<T>(PropertyInfo prop, string op, string[] values, string key)
    {
        var x = Expression.Parameter(typeof(T), "x");
        var member = Expression.Property(x, prop);
        var isString = prop.PropertyType == typeof(string);

        Expression? body = null;
        foreach (var raw in values)
        {
            Expression clause;
            switch (op)
            {
                case "contains":
                case "like":
                    if (!isString) throw Bad(key);
                    clause = TextOp(member, raw, ContainsMethod);
                    break;
                case "startswith":
                    if (!isString) throw Bad(key);
                    clause = TextOp(member, raw, StartsWithMethod);
                    break;
                case "endswith":
                    if (!isString) throw Bad(key);
                    clause = TextOp(member, raw, EndsWithMethod);
                    break;
                default:
                {
                    var valueType = Nullable.GetUnderlyingType(prop.PropertyType) ?? prop.PropertyType;
                    var constant = Expression.Convert(Expression.Constant(ParseValue(raw, valueType, key)), prop.PropertyType);
                    clause = op switch
                    {
                        "eq" or "in" => Expression.Equal(member, constant),
                        "ne" => Expression.NotEqual(member, constant),
                        _ when isString => throw Bad(key), // ranges only make sense for numbers and dates
                        "gte" => Expression.GreaterThanOrEqual(member, constant),
                        "lte" => Expression.LessThanOrEqual(member, constant),
                        "gt" => Expression.GreaterThan(member, constant),
                        "lt" => Expression.LessThan(member, constant),
                        _ => throw Bad(key),
                    };
                    break;
                }
            }
            // Several values for the same key mean "any of".
            body = body is null ? clause : Expression.OrElse(body, clause);
        }
        return Expression.Lambda<Func<T, bool>>(body!, x);
    }

    private static object ParseValue(string raw, Type type, string key)
    {
        var t = Nullable.GetUnderlyingType(type) ?? type;
        try
        {
            if (t == typeof(string)) return raw;
            if (t == typeof(DateOnly)) return DateOnly.Parse(raw, CultureInfo.InvariantCulture);
            if (t == typeof(DateTime))
                return DateTime.Parse(raw, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal);
            if (t == typeof(bool)) return bool.Parse(raw);
            return Convert.ChangeType(raw, t, CultureInfo.InvariantCulture)!;
        }
        catch (Exception ex) when (ex is FormatException or OverflowException or InvalidCastException)
        {
            throw Bad(key);
        }
    }

    private static IQueryable<T> AddOrder<T>(IQueryable<T> source, PropertyInfo prop, bool descending, bool thenBy)
    {
        var x = Expression.Parameter(typeof(T), "x");
        var selector = Expression.Lambda(Expression.Property(x, prop), x);
        var method = (thenBy, descending) switch
        {
            (false, false) => "OrderBy",
            (false, true) => "OrderByDescending",
            (true, false) => "ThenBy",
            _ => "ThenByDescending",
        };
        var call = Expression.Call(typeof(Queryable), method, [typeof(T), prop.PropertyType], source.Expression, Expression.Quote(selector));
        return source.Provider.CreateQuery<T>(call);
    }
}
