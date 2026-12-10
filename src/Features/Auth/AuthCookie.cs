namespace Atlas.Features.Auth;

/// <summary>
///     HttpOnly 认证 Cookie 的名称与选项，登录、登出与 JWT 校验共用
/// </summary>
public static class AuthCookie
{
    public const string Name = "atlas_token";

    // 刷新令牌 Cookie，由 /api/auth/refresh 读取并轮换
    public const string RefreshName = "atlas_refresh";

    // 记录会话所属的飞牛用户；同一浏览器换用户后旧会话据此失效
    public const string GatewayUserCookie = "atlas_gw_user";

    /// <summary>
    ///     明文 HTTP 下的名称后缀。Secure Cookie 不允许被非安全来源的同名 Cookie 覆盖
    ///     （RFC 6265bis），两种协议同名时，从 HTTPS 切回 HTTP 后浏览器会丢弃新 Cookie，
    ///     表现为登录成功但后续请求始终未认证
    /// </summary>
    private const string InsecureSuffix = "_http";

    public static string NameFor(HttpRequest request)
    {
        return request.IsHttps ? Name : Name + InsecureSuffix;
    }

    public static string RefreshNameFor(HttpRequest request)
    {
        return request.IsHttps ? RefreshName : RefreshName + InsecureSuffix;
    }

    /// <summary>
    ///     HTTPS 下标记 Secure，明文 HTTP 下不标记。未配置证书时站点只能走 HTTP，
    ///     强制 Secure 会让浏览器直接丢弃 Cookie，登录返回成功但后续请求全部 401
    /// </summary>
    public static CookieOptions Options(HttpRequest request, DateTime? expiresAt = null)
    {
        return new CookieOptions
        {
            HttpOnly = true,
            Secure = request.IsHttps,
            SameSite = SameSiteMode.Lax,
            // 网关部署挂在 /app/{appname} 下，Cookie 收敛到该前缀，避免与飞牛其他应用同名
            Path = PathFor(request),
            Expires = expiresAt is null ? null : new DateTimeOffset(expiresAt.Value)
        };
    }

    public static CookieOptions GatewayUserOptions(HttpRequest request)
    {
        return new CookieOptions
        {
            HttpOnly = true,
            Secure = request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = PathFor(request)
        };
    }

    public static void Delete(HttpContext context)
    {
        var request = context.Request;

        // Response.Cookies 按名称去重，同名 Cookie 的多个作用域只能直接写头
        foreach (var path in DeletePaths(request))
        {
            AppendExpired(context, NameFor(request), path, request.IsHttps);
            AppendExpired(context, RefreshNameFor(request), path, request.IsHttps);
        }
    }

    /// <summary>根路径是升级前遗留，末尾带斜杠是早期网关版本使用的作用域</summary>
    private static IEnumerable<string> DeletePaths(HttpRequest request)
    {
        yield return "/";

        if (!request.PathBase.HasValue) yield break;

        yield return request.PathBase.Value!;
        yield return $"{request.PathBase.Value}/";
    }

    private static void AppendExpired(
        HttpContext context, string name, string path, bool secure)
    {
        var value = $"{name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path={path}; samesite=lax; httponly";
        if (secure) value += "; secure";

        context.Response.Headers.Append("Set-Cookie", value);
    }

    private static string PathFor(HttpRequest request)
    {
        return request.PathBase.HasValue ? request.PathBase.Value! : "/";
    }
}