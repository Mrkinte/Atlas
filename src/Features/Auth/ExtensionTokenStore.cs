using System.Globalization;
using FreeSql;

namespace Atlas.Features.Auth;

/// <summary>扩展令牌版本号与展示信息：版本号自增让旧令牌立即失效</summary>
public class ExtensionTokenStore(IFreeSql fsql)
{
    private const string VersionKey = "Extension:TokenVersion";
    private const string PrefixKey = "Extension:TokenPrefix";
    private const string ExpiresAtKey = "Extension:TokenExpiresAt";

    public async Task<int> GetVersionAsync(CancellationToken ct = default)
    {
        var value = await fsql.Select<ConfigEntity>()
            .Where(item => item.ConfigKey == VersionKey)
            .FirstAsync(item => item.ConfigValue, ct);

        return int.TryParse(value, out var version) ? version : 0;
    }

    public async Task<(string? Prefix, DateTime? ExpiresAt)> GetInfoAsync(CancellationToken ct = default)
    {
        var prefix = await fsql.Select<ConfigEntity>()
            .Where(item => item.ConfigKey == PrefixKey)
            .FirstAsync(item => item.ConfigValue, ct);

        var expiresAt = await fsql.Select<ConfigEntity>()
            .Where(item => item.ConfigKey == ExpiresAtKey)
            .FirstAsync(item => item.ConfigValue, ct);

        return (
            string.IsNullOrEmpty(prefix) ? null : prefix,
            DateTime.TryParse(expiresAt, CultureInfo.InvariantCulture,
                DateTimeStyles.RoundtripKind, out var value) ? value : null);
    }

    /// <summary>推进版本号：此前签发的令牌立即失效</summary>
    public async Task<int> RotateAsync(CancellationToken ct = default)
    {
        var next = await GetVersionAsync(ct) + 1;
        await UpsertAsync(VersionKey, next.ToString(), ct);
        return next;
    }

    public async Task SaveIssuedAsync(string prefix, DateTime expiresAt, CancellationToken ct = default)
    {
        await UpsertAsync(PrefixKey, prefix, ct);
        await UpsertAsync(ExpiresAtKey, expiresAt.ToUniversalTime().ToString("O"), ct);
    }

    public async Task RevokeAsync(CancellationToken ct = default)
    {
        await RotateAsync(ct);

        await fsql.Delete<ConfigEntity>()
            .Where(item => item.ConfigKey == PrefixKey || item.ConfigKey == ExpiresAtKey)
            .ExecuteAffrowsAsync(ct);
    }

    private async Task UpsertAsync(string key, string value, CancellationToken ct)
    {
        await fsql.InsertOrUpdate<ConfigEntity>()
            .SetSource(new ConfigEntity
            {
                ConfigKey = key,
                ConfigValue = value
            })
            .ExecuteAffrowsAsync(ct);
    }
}
