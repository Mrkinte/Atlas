using Atlas.Features.Auth.Contracts;

namespace Atlas.Features.Auth;

public class ExtensionAuthService(
    AuthService authService,
    AuthTokenService tokenService,
    RefreshTokenStore refreshStore)
{
    public async Task<ExtensionTokenResponse?> LoginAsync(
        string username, string password, CancellationToken ct = default)
    {
        var user = await authService.VerifyCredentialsAsync(username, password, ct);

        if (user is null) return null;

        var (accessToken, accessExpiresAt) =
            tokenService.GenerateToken(user.Id, user.Username, user.PasswordVersion);

        // 扩展没有「记住我」选项，刷新令牌固定 30 天
        var refresh = await refreshStore.CreateAsync(user.Id, rememberMe: true, ct);

        return new ExtensionTokenResponse
        {
            Username = user.Username,
            AccessToken = accessToken,
            AccessTokenExpiresAt = accessExpiresAt,
            RefreshToken = refresh.Token,
            RefreshTokenExpiresAt = refresh.ExpiresAt
        };
    }

    public async Task<ExtensionTokenResponse?> RefreshAsync(
        string refreshToken, CancellationToken ct = default)
    {
        var rotation = await refreshStore.RotateAsync(refreshToken, ct);

        if (rotation.Status != RefreshRotationStatus.Rotated || rotation.Result is null) return null;

        var rotated = rotation.Result;

        var user = await authService.FindByIdAsync(rotated.UserId, ct);

        if (user is null)
        {
            await refreshStore.RevokeAsync(rotated.Token, ct);
            return null;
        }

        var (accessToken, accessExpiresAt) =
            tokenService.GenerateToken(user.Id, user.Username, user.PasswordVersion);

        return new ExtensionTokenResponse
        {
            Username = user.Username,
            AccessToken = accessToken,
            AccessTokenExpiresAt = accessExpiresAt,
            RefreshToken = rotated.Token,
            RefreshTokenExpiresAt = rotated.ExpiresAt
        };
    }

    public Task LogoutAsync(string refreshToken, CancellationToken ct = default)
    {
        return refreshStore.RevokeAsync(refreshToken, ct);
    }
}
