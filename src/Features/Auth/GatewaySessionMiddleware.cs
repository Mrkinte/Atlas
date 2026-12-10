using System.Security.Claims;

namespace Atlas.Features.Auth;

/// <summary>
///     网关管理员免密建立 Atlas 会话，并把会话绑定到飞牛用户。
///     同一浏览器切换飞牛用户后旧会话立即作废，避免普通用户沿用管理员的 Cookie
/// </summary>
public static class GatewaySessionMiddleware
{
    private const string SwitchedUserItem = "atlas.gateway-user-switched";

    /// <summary>本次请求刚签发了网关会话，状态接口据此把即时会话报告为已登录</summary>
    public const string SessionIssuedItem = "atlas.gateway-session-issued";

    public static IApplicationBuilder UseGatewaySession(this IApplicationBuilder app)
    {
        return app.Use(async (context, next) =>
        {
            var gatewayUser = AuthRoleService.GetGatewayUser(context);
            if (gatewayUser is null)
            {
                LogMissingUserHeader(context);
                await next(context);
                return;
            }

            var user = gatewayUser.Value;
            var request = context.Request;
            var switched = !string.Equals(
                request.Cookies[AuthCookie.GatewayUserCookie],
                user.UserId,
                StringComparison.Ordinal);

            // 扩展令牌是管理员显式签发的独立凭据，不受飞牛用户角色影响；
            // 其余非管理员只能是只读访客：不下发会话，也绝不沿用任何既有会话
            if (!user.IsAdmin
                && !context.User.HasClaim(
                    JwtDefaults.ExtensionScopeClaim, JwtDefaults.ExtensionScopeCards))
            {
                if (request.Cookies.ContainsKey(AuthCookie.NameFor(request))
                    || request.Cookies.ContainsKey(AuthCookie.RefreshNameFor(request)))
                    AuthCookie.Delete(context);

                // 请求自带的旧令牌仍会被认证中间件解析，标记后由守卫在认证之后清空身份
                context.Items[SwitchedUserItem] = true;

                if (switched)
                    context.Response.Cookies.Append(
                        AuthCookie.GatewayUserCookie,
                        user.UserId,
                        AuthCookie.GatewayUserOptions(request));

                await next(context);
                return;
            }

            if (!user.IsAdmin)
            {
                // 使用扩展令牌的普通飞牛用户：只放行令牌作用域内的卡片操作，不建立 Atlas 会话
                if (switched)
                    context.Response.Cookies.Append(
                        AuthCookie.GatewayUserCookie,
                        user.UserId,
                        AuthCookie.GatewayUserOptions(request));

                await next(context);
                return;
            }

            if (switched)
            {
                // 换了飞牛用户，或升级前留下的无前缀 Cookie：旧会话一律作废
                AuthCookie.Delete(context);
                context.Items[SwitchedUserItem] = true;

                context.Response.Cookies.Append(
                    AuthCookie.GatewayUserCookie,
                    user.UserId,
                    AuthCookie.GatewayUserOptions(request));
            }

            // 以认证结果为准判断是否需要新会话，避免 Cookie 未过期但令牌已过期时卡死
            if ((switched || context.User.Identity?.IsAuthenticated != true) && ShouldIssue(context))
                await IssueSessionAsync(context);

            await next(context);
        });
    }

    /// <summary>
    ///     切换用户的那次请求仍带着旧令牌，认证完成后清掉身份；
    ///     随后直接按网关转发的用户头建立身份，远程访问即使拿不到会话 Cookie 也能保持管理员权限
    /// </summary>
    public static IApplicationBuilder UseGatewayIdentity(this IApplicationBuilder app)
    {
        return app.Use(async (context, next) =>
        {
            if (context.Items.ContainsKey(SwitchedUserItem))
                context.User = new ClaimsPrincipal(new ClaimsIdentity());

            if (context.User.Identity?.IsAuthenticated != true
                && AuthRoleService.GetGatewayUser(context) is { IsAdmin: true } admin)
                context.User = CreatePrincipal(context, admin);

            await next(context);
        });
    }

    private static ClaimsPrincipal CreatePrincipal(HttpContext context, GatewayUser user)
    {
        var username = context.Request.Headers[AuthRoleService.UsernameHeader].ToString();
        var identity = new ClaimsIdentity(
            new[] { new Claim(ClaimTypes.Name, string.IsNullOrWhiteSpace(username) ? "atlas" : username) },
            "GatewayHeaders");

        identity.AddClaim(new Claim("atlas:gateway-uid", user.UserId));

        return new ClaimsPrincipal(identity);
    }

    private static async Task IssueSessionAsync(HttpContext context)
    {
        var request = context.Request;
        var authService = context.RequestServices.GetRequiredService<AuthService>();
        var tokenService = context.RequestServices.GetRequiredService<AuthTokenService>();

        // 独立部署只有一个账号，网关管理员直接映射到该账号
        var user = await authService.FindFirstAsync(context.RequestAborted);
        if (user is null) return;

        var (token, expiresAt) = tokenService.GenerateToken(
            user.Id, user.Username, user.PasswordVersion);

        context.Response.Cookies.Append(
            AuthCookie.NameFor(request), token, AuthCookie.Options(request, expiresAt));

        // 网关模式下不开放刷新接口，会话在过期后由下一次请求按网关心跳重新签发
        context.Items[SessionIssuedItem] = user.Username;
    }

    /// <summary>只对页面入口与接口的 GET 请求签发，避免静态资源并发触发重复查库</summary>
    private static bool ShouldIssue(HttpContext context)
    {
        if (!HttpMethods.IsGet(context.Request.Method)) return false;

        return !Path.HasExtension(context.Request.Path.Value);
    }

    /// <summary>本机来源却没有网关用户头时留一条记录，便于排查远程访问链路</summary>
    private static void LogMissingUserHeader(HttpContext context)
    {
        var request = context.Request;
        if (Path.HasExtension(request.Path.Value)) return;

        var peer = AuthRoleService.GetPeerAddress(context);
        if (!AuthRoleService.IsLocalPeer(peer)) return;

        context.RequestServices
            .GetRequiredService<ILoggerFactory>()
            .CreateLogger(typeof(GatewaySessionMiddleware))
            .LogWarning(
                "网关来源缺少 X-Trim-Userid：peer={Peer} client={Client} host={Host} path={Path}",
                peer?.ToString() ?? "socket",
                context.Connection.RemoteIpAddress?.ToString() ?? "-",
                request.Host.Value,
                request.Path.Value);
    }
}
