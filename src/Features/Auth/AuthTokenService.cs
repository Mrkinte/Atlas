using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace Atlas.Features.Auth;

public class AuthTokenService(JwtKeyProvider keyProvider)
{
    public (string Token, DateTime ExpiresAt) GenerateToken(
        int userId, string username, int passwordVersion)
    {
        return GenerateToken(
            userId,
            username,
            passwordVersion,
            TimeSpan.FromMinutes(JwtDefaults.AccessTokenExpiresMinutes),
            []);
    }

    /// <summary>浏览器扩展令牌：长期有效，携带作用域与版本号，重新生成后旧令牌失效</summary>
    public (string Token, DateTime ExpiresAt) GenerateExtensionToken(
        int userId, string username, int passwordVersion, int extensionVersion)
    {
        return GenerateToken(
            userId,
            username,
            passwordVersion,
            TimeSpan.FromDays(JwtDefaults.ExtensionTokenExpiresDays),
            [
                new Claim(JwtDefaults.ExtensionScopeClaim, JwtDefaults.ExtensionScopeCards),
                new Claim(JwtDefaults.ExtensionVersionClaim, extensionVersion.ToString())
            ]);
    }

    private (string Token, DateTime ExpiresAt) GenerateToken(
        int userId, string username, int passwordVersion,
        TimeSpan lifetime, IEnumerable<Claim> extraClaims)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(keyProvider.GetKey()));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var expiresAt = DateTime.UtcNow.Add(lifetime);

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Name, username),
            new(JwtDefaults.PasswordVersionClaim, passwordVersion.ToString()),
            // jti 用于登出时精确吊销单个 Token
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N"))
        };
        claims.AddRange(extraClaims);

        var token = new JwtSecurityToken(
            JwtDefaults.Issuer,
            JwtDefaults.Audience,
            claims,
            expires: expiresAt,
            signingCredentials: credentials);

        return (new JwtSecurityTokenHandler().WriteToken(token), expiresAt);
    }
}