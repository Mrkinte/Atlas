using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Atlas.Features.Auth;
using Atlas.Features.Auth.Entities;
using Atlas.Tests.TestSupport;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.IdentityModel.Tokens;

namespace Atlas.Tests;

/// <summary>
///     扩展登录签发的令牌与浏览器会话完全独立：不写 Cookie，刷新令牌固定 30 天
///     刷新沿用同一令牌族，重放检测与登出吊销的行为由 RefreshTokenStore 决定
/// </summary>
public class ExtensionAuthServiceTests
{
    private const string Username = "atlas";

    private const string Password = "secret";

    [Fact]
    public async Task 正确凭据返回双令牌且访问令牌可验证()
    {
        using var host = new TestHost();
        host.InitializeSchema();
        var user = SeedUser(host);
        host.KeyProvider.SetKey(Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)));
        var service = CreateService(host);

        var result = await service.LoginAsync(Username, Password);

        Assert.NotNull(result);
        Assert.Equal(Username, result!.Username);
        Assert.NotEmpty(result.AccessToken);
        Assert.NotEmpty(result.RefreshToken);

        // Issuer / Audience / 签名 / 生命周期全部校验，防止扩展拿到浏览器无法验签的令牌
        var principal = Validate(host, result.AccessToken);
        Assert.Equal(user.Id.ToString(), principal.FindFirstValue(ClaimTypes.NameIdentifier));
        Assert.Equal(Username, principal.FindFirstValue(ClaimTypes.Name));

        Assert.InRange(
            result.RefreshTokenExpiresAt,
            DateTime.UtcNow.AddDays(30).AddMinutes(-1),
            DateTime.UtcNow.AddDays(30).AddMinutes(1));
    }

    [Fact]
    public async Task 密码错误与用户不存在都返回空()
    {
        using var host = new TestHost();
        host.InitializeSchema();
        SeedUser(host);
        host.KeyProvider.SetKey(Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)));
        var service = CreateService(host);

        Assert.Null(await service.LoginAsync(Username, "wrong"));
        Assert.Null(await service.LoginAsync("nobody", Password));
    }

    [Fact]
    public async Task 刷新返回新的双令牌且新刷新令牌可继续刷新()
    {
        using var host = new TestHost();
        host.InitializeSchema();
        SeedUser(host);
        host.KeyProvider.SetKey(Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)));
        var service = CreateService(host);

        var login = await service.LoginAsync(Username, Password);
        Assert.NotNull(login);

        var refreshed = await service.RefreshAsync(login!.RefreshToken);

        Assert.NotNull(refreshed);
        Assert.NotEqual(login.AccessToken, refreshed!.AccessToken);
        Assert.NotEqual(login.RefreshToken, refreshed.RefreshToken);

        var again = await service.RefreshAsync(refreshed.RefreshToken);
        Assert.NotNull(again);
        Assert.Equal(Username, again!.Username);
    }

    [Fact]
    public async Task 无效刷新令牌返回空()
    {
        using var host = new TestHost();
        host.InitializeSchema();
        SeedUser(host);
        host.KeyProvider.SetKey(Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)));
        var service = CreateService(host);

        Assert.Null(await service.RefreshAsync("unknown-token"));
    }

    [Fact]
    public async Task 登出吊销整个会话家族()
    {
        using var host = new TestHost();
        host.InitializeSchema();
        SeedUser(host);
        host.KeyProvider.SetKey(Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)));
        var service = CreateService(host);

        var login = await service.LoginAsync(Username, Password);
        Assert.NotNull(login);

        var refreshed = await service.RefreshAsync(login!.RefreshToken);
        Assert.NotNull(refreshed);

        await service.LogoutAsync(refreshed!.RefreshToken);

        // 登出按 FamilyId 删除，轮换前的旧令牌同样失效
        Assert.Null(await service.RefreshAsync(refreshed.RefreshToken));
        Assert.Null(await service.RefreshAsync(login.RefreshToken));
    }

    private static ExtensionAuthService CreateService(TestHost host)
    {
        var store = new RefreshTokenStore(host.Fsql, NullLogger<RefreshTokenStore>.Instance);
        return new ExtensionAuthService(
            new AuthService(host.Fsql, store),
            new AuthTokenService(host.KeyProvider),
            store);
    }

    private static UserEntity SeedUser(TestHost host)
    {
        // cost 4 只为测试提速，生产仍用 12
        host.Fsql.Insert(new UserEntity
        {
            Username = Username,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(Password, 4)
        }).ExecuteAffrows();

        return host.Fsql.Select<UserEntity>()
            .Where(u => u.Username == Username)
            .First();
    }

    private static ClaimsPrincipal Validate(TestHost host, string token)
    {
        var parameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(host.KeyProvider.GetKey())),
            ValidateIssuer = true,
            ValidIssuer = JwtDefaults.Issuer,
            ValidateAudience = true,
            ValidAudience = JwtDefaults.Audience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };

        return new JwtSecurityTokenHandler().ValidateToken(token, parameters, out _);
    }
}
