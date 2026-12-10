using Atlas.Features.Auth.Entities;

namespace Atlas.Features.Auth;

/// <summary>
///     用户数据访问与凭据变更。端点与 CLI 命令不直接查询 IFreeSql，统一经过这里
/// </summary>
public class AuthService(IFreeSql fsql, RefreshTokenStore refreshStore)
{
    // 用户不存在时也跑一次 BCrypt，避免用响应时间枚举用户名
    private static readonly string DummyPasswordHash =
        BCrypt.Net.BCrypt.HashPassword("atlas-dummy-password", 12);

    public async Task<UserEntity?> FindByUsernameAsync(string username, CancellationToken ct = default)
    {
        return await fsql.Select<UserEntity>()
            .Where(u => u.Username == username)
            .FirstAsync(ct);
    }

    /// <summary>用户名不存在或密码错误都返回 null</summary>
    public async Task<UserEntity?> VerifyCredentialsAsync(
        string username, string password, CancellationToken ct = default)
    {
        var user = await FindByUsernameAsync(username, ct);

        var passwordOk = BCrypt.Net.BCrypt.Verify(
            password, user?.PasswordHash ?? DummyPasswordHash);

        return user is not null && passwordOk ? user : null;
    }

    /// <summary>独立部署只有一个账号，网关免密登录取该账号</summary>
    public async Task<UserEntity?> FindFirstAsync(CancellationToken ct = default)
    {
        return await fsql.Select<UserEntity>()
            .OrderBy(u => u.Id)
            .FirstAsync(ct);
    }

    public async Task<UserEntity?> FindByIdAsync(int userId, CancellationToken ct = default)
    {
        return await fsql.Select<UserEntity>()
            .Where(u => u.Id == userId)
            .FirstAsync(ct);
    }

    public Task<List<UserEntity>> ListAsync(CancellationToken ct = default)
    {
        return fsql.Select<UserEntity>()
            .OrderBy(u => u.Id)
            .ToListAsync(ct);
    }

    public Task<bool> IsUsernameTakenAsync(string username, int excludeUserId, CancellationToken ct = default)
    {
        return fsql.Select<UserEntity>()
            .Where(u => u.Username == username && u.Id != excludeUserId)
            .AnyAsync(ct);
    }

    /// <summary>
    ///     密码版本 +1 让该用户已签发的访问令牌立即失效，并吊销全部刷新令牌，改密后必须重新登录
    /// </summary>
    public async Task ChangePasswordAsync(
        int userId,
        int currentPasswordVersion,
        string newPassword,
        CancellationToken ct = default)
    {
        await fsql.Update<UserEntity>()
            .Where(u => u.Id == userId)
            .Set(u => u.PasswordHash, BCrypt.Net.BCrypt.HashPassword(newPassword, 12))
            .Set(u => u.PasswordVersion, currentPasswordVersion + 1)
            .ExecuteAffrowsAsync(ct);

        await refreshStore.RevokeAllForUserAsync(userId, ct);
    }

    /// <summary>改用户名不动密码版本，已签发的令牌继续有效</summary>
    public Task ChangeUsernameAsync(int userId, string newUsername, CancellationToken ct = default)
    {
        return fsql.Update<UserEntity>()
            .Where(u => u.Id == userId)
            .Set(u => u.Username, newUsername)
            .ExecuteAffrowsAsync(ct);
    }
}