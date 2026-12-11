using System.Net;
using System.Security.Claims;
using Atlas.Features.Auth.Contracts;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.IdentityModel.JsonWebTokens;

namespace Atlas.Features.Auth;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(
        this IEndpointRouteBuilder endpoints, DeploymentMode deploymentMode)
    {
        var group = endpoints.MapGroup("/api/auth").WithTags("Auth");

        // 网关部署由网关校验登录态，密码登录、令牌刷新与账户凭据维护一律不开放
        if (deploymentMode == DeploymentMode.Standalone)
        {
            group.MapPost("/login", Login).AllowAnonymous().RequireIpRateLimit(IpRateLimitPolicies.Auth);
            group.MapPost("/extension/login", ExtensionLogin).AllowAnonymous().RequireIpRateLimit(IpRateLimitPolicies.Auth);
            group.MapPost("/extension/refresh", ExtensionRefresh).AllowAnonymous().RequireIpRateLimit(IpRateLimitPolicies.Refresh);
            group.MapPost("/refresh", Refresh).AllowAnonymous().RequireIpRateLimit(IpRateLimitPolicies.Refresh);
            group.MapPost("/reset-password", ResetPassword).RequireAuthorization();
            group.MapPost("/change-username", ChangeUsername).RequireAuthorization();
        }

        // 匿名：查询状态、登出；其余端点受兜底授权策略保护
        group.MapPost("/extension/logout", ExtensionLogout).AllowAnonymous();
        // 已登录管理员为浏览器扩展签发/查看/失效长期令牌，两种部署形态都可用
        group.MapGet("/extension/token", GetExtensionToken).RequireAuthorization();
        group.MapPost("/extension/token", IssueExtensionToken).RequireAuthorization();
        group.MapDelete("/extension/token", RevokeExtensionToken).RequireAuthorization();
        group.MapGet("/status", (
                ClaimsPrincipal principal,
                HttpContext httpContext,
                DeploymentMode mode,
                string? debug) => GetStatus(
                principal,
                httpContext,
                mode,
                string.Equals(debug, "1", StringComparison.Ordinal)
                || string.Equals(debug, "true", StringComparison.OrdinalIgnoreCase)))
            .AllowAnonymous();
        // 匿名可调用：访问令牌过期时授权中间件会先拒绝请求，刷新令牌就没法吊销了，
        // 所以登出自己处理两种凭证
        group.MapPost("/logout", Logout).AllowAnonymous();

        return endpoints;
    }

    private static async Task<Results<Ok<LoginResponse>, UnauthorizedHttpResult, ProblemHttpResult>>
        Login(
            LoginRequest request,
            HttpContext httpContext,
            AuthService authService,
            AuthTokenService tokenService,
            RefreshTokenStore refreshStore,
            LoginAttemptLimiter loginLimiter,
            CancellationToken ct)
    {
        // 空密码进 BCrypt 会抛异常
        if (string.IsNullOrWhiteSpace(request.Username) || string.IsNullOrEmpty(request.Password))
            return TypedResults.Problem(statusCode: StatusCodes.Status400BadRequest);

        var username = request.Username.Trim();

        // 单账号锁定，补 IP 限流覆盖不到的暴力破解
        if (loginLimiter.IsBlocked(username, out var retryAfter))
        {
            httpContext.Response.Headers["Retry-After"] =
                ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
            return TypedResults.Problem(statusCode: StatusCodes.Status429TooManyRequests);
        }

        var user = await authService.VerifyCredentialsAsync(username, request.Password, ct);

        // 用户不存在或密码错误统一返回 401，不泄露用户是否存在
        if (user is null)
        {
            loginLimiter.RegisterFailure(username);
            return TypedResults.Unauthorized();
        }

        loginLimiter.Reset(username);

        var (token, expiresAt) = tokenService.GenerateToken(user.Id, user.Username, user.PasswordVersion);
        httpContext.Response.Cookies.Append(
            AuthCookie.NameFor(httpContext.Request),
            token,
            AuthCookie.Options(httpContext.Request, expiresAt));

        var refresh = await refreshStore.CreateAsync(user.Id, request.RememberMe, ct);
        httpContext.Response.Cookies.Append(
            AuthCookie.RefreshNameFor(httpContext.Request),
            refresh.Token,
            AuthCookie.Options(httpContext.Request, refresh.ExpiresAt));

        return TypedResults.Ok(new LoginResponse
        {
            Username = user.Username,
            ExpiresAt = expiresAt
        });
    }

    private static async Task<Results<Ok<ExtensionTokenResponse>, UnauthorizedHttpResult, ProblemHttpResult>>
        ExtensionLogin(
            ExtensionLoginRequest request,
            HttpContext httpContext,
            ExtensionAuthService extensionAuth,
            LoginAttemptLimiter loginLimiter,
            CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Username) || string.IsNullOrEmpty(request.Password))
            return TypedResults.Problem(statusCode: StatusCodes.Status400BadRequest);

        var username = request.Username.Trim();

        // 与浏览器登录共用单账号锁定，防止扩展接口绕过失败次数限制
        if (loginLimiter.IsBlocked(username, out var retryAfter))
        {
            httpContext.Response.Headers["Retry-After"] =
                ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
            return TypedResults.Problem(statusCode: StatusCodes.Status429TooManyRequests);
        }

        var tokens = await extensionAuth.LoginAsync(username, request.Password, ct);

        if (tokens is null)
        {
            loginLimiter.RegisterFailure(username);
            return TypedResults.Unauthorized();
        }

        loginLimiter.Reset(username);

        return TypedResults.Ok(tokens);
    }

    private static async Task<Results<Ok<ExtensionTokenResponse>, UnauthorizedHttpResult>>
        ExtensionRefresh(
            ExtensionRefreshRequest request,
            ExtensionAuthService extensionAuth,
            CancellationToken ct)
    {
        // 空令牌直接拒绝，省去一次数据库查询
        if (string.IsNullOrWhiteSpace(request.RefreshToken)) return TypedResults.Unauthorized();

        var tokens = await extensionAuth.RefreshAsync(request.RefreshToken, ct);

        if (tokens is null) return TypedResults.Unauthorized();

        return TypedResults.Ok(tokens);
    }

    private static async Task<NoContent> ExtensionLogout(
        ExtensionLogoutRequest request,
        ExtensionAuthService extensionAuth,
        CancellationToken ct)
    {
        // 令牌无效或已吊销也返回 204，登出保持幂等
        if (!string.IsNullOrEmpty(request.RefreshToken))
            await extensionAuth.LogoutAsync(request.RefreshToken, ct);

        return TypedResults.NoContent();
    }

    private static async Task<Results<Ok<ExtensionAccessTokenResponse>, UnauthorizedHttpResult>>
        IssueExtensionToken(
            ClaimsPrincipal principal,
            AuthService authService,
            AuthTokenService tokenService,
            ExtensionTokenStore tokenStore,
            CancellationToken ct)
    {
        if (!int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
            return TypedResults.Unauthorized();

        var user = await authService.FindByIdAsync(userId, ct);

        if (user is null) return TypedResults.Unauthorized();

        // 每次生成都推进版本号，之前签发的令牌立即失效
        var version = await tokenStore.RotateAsync(ct);
        var (token, expiresAt) = tokenService.GenerateExtensionToken(
            user.Id, user.Username, user.PasswordVersion, version);

        // 只保留签名尾部 12 位用于展示，令牌本体不落库
        await tokenStore.SaveIssuedAsync(token[^12..], expiresAt, ct);

        return TypedResults.Ok(new ExtensionAccessTokenResponse
        {
            Token = token,
            ExpiresAt = expiresAt
        });
    }

    private static async Task<Ok<ExtensionAccessTokenStatusResponse>> GetExtensionToken(
        ExtensionTokenStore tokenStore,
        CancellationToken ct)
    {
        var (prefix, expiresAt) = await tokenStore.GetInfoAsync(ct);

        return TypedResults.Ok(new ExtensionAccessTokenStatusResponse
        {
            Prefix = prefix,
            ExpiresAt = expiresAt
        });
    }

    private static async Task<NoContent> RevokeExtensionToken(
        ExtensionTokenStore tokenStore,
        CancellationToken ct)
    {
        await tokenStore.RevokeAsync(ct);

        return TypedResults.NoContent();
    }

    // 未登录也返回 200，由前端按 isAuthenticated 决定跳转，避免把 401 当错误处理
    private static Ok<AuthStatusResponse> GetStatus(
        ClaimsPrincipal principal,
        HttpContext httpContext,
        DeploymentMode mode,
        bool debug)
    {
        var username = principal.Identity?.IsAuthenticated == true
            ? principal.FindFirstValue(ClaimTypes.Name)
            : httpContext.Items[GatewaySessionMiddleware.SessionIssuedItem] as string;

        var response = new AuthStatusResponse
        {
            IsAuthenticated = username is not null,
            Username = username,
            GatewayMode = mode == DeploymentMode.Gateway
        };

        if (mode == DeploymentMode.Gateway) response.RemoteAccessHost = BuildRemoteAccessHost(httpContext);

        if (debug) response.Gateway = BuildGatewayDebug(httpContext);

        return TypedResults.Ok(response);
    }

    /// <summary>网关转发时 Host 已改写为规范域名；端口直连不属于网关请求，不返回</summary>
    private static string? BuildRemoteAccessHost(HttpContext httpContext)
    {
        if (!AuthRoleService.IsGatewayRequest(httpContext)) return null;

        var host = httpContext.Request.Host.Host;
        if (string.IsNullOrEmpty(host)) return null;

        // PathBase 形如 /app/atlas-fnos，第二段是当前应用名；子域入口打开时要先剥掉
        var segments = httpContext.Request.PathBase.Value?.Split(
            '/', StringSplitOptions.RemoveEmptyEntries);
        var appName = segments is { Length: > 1 } ? segments[1] : null;

        return appName is not null
               && host.StartsWith($"{appName}.", StringComparison.OrdinalIgnoreCase)
            ? host[(appName.Length + 1)..]
            : host;
    }

    private static GatewayDebugInfo BuildGatewayDebug(HttpContext httpContext)
    {
        var request = httpContext.Request;
        var peer = AuthRoleService.GetPeerAddress(httpContext);

        return new GatewayDebugInfo
        {
            GatewayRequest = AuthRoleService.IsGatewayRequest(httpContext),
            ViaSocket = peer is null,
            ViaLoopback = peer is not null && IPAddress.IsLoopback(peer),
            PeerIsLocal = AuthRoleService.IsLocalPeer(peer),
            PeerIp = peer?.ToString(),
            ClientIp = httpContext.Connection.RemoteIpAddress?.ToString(),
            HasUserHeader = !string.IsNullOrWhiteSpace(
                request.Headers[AuthRoleService.UserIdHeader]),
            IsAdminHeader = request.Headers[AuthRoleService.AdminHeader].ToString(),
            UsernameHeader = request.Headers[AuthRoleService.UsernameHeader].ToString(),
            Scheme = request.Scheme,
            Host = request.Host.Value,
            PathBase = request.PathBase.Value
        };
    }

    private static async Task<Results<Ok<LoginResponse>, UnauthorizedHttpResult>> Refresh(
        HttpContext httpContext,
        AuthService authService,
        AuthTokenService tokenService,
        RefreshTokenStore refreshStore,
        CancellationToken ct)
    {
        if (!httpContext.Request.Cookies.TryGetValue(
                AuthCookie.RefreshNameFor(httpContext.Request), out var refreshToken)
            || string.IsNullOrEmpty(refreshToken))
            return TypedResults.Unauthorized();

        // 旧刷新令牌立即作废；宽限期内重复使用按并发刷新补发，超出宽限期按泄露整族吊销
        var rotation = await refreshStore.RotateAsync(refreshToken, ct);

        if (rotation.Status != RefreshRotationStatus.Rotated || rotation.Result is null)
        {
            // 仅在检测到重用时清 Cookie；普通失效不清，避免并发请求把另一个请求刚下发的新 Cookie 删掉
            if (rotation.Status == RefreshRotationStatus.Reused) DeleteAuthCookies(httpContext);

            return TypedResults.Unauthorized();
        }

        var rotated = rotation.Result;

        var user = await authService.FindByIdAsync(rotated.UserId, ct);

        if (user is null)
        {
            await refreshStore.RevokeAsync(rotated.Token, ct);
            DeleteAuthCookies(httpContext);
            return TypedResults.Unauthorized();
        }

        var (token, expiresAt) = tokenService.GenerateToken(user.Id, user.Username, user.PasswordVersion);

        httpContext.Response.Cookies.Append(
            AuthCookie.NameFor(httpContext.Request),
            token,
            AuthCookie.Options(httpContext.Request, expiresAt));

        httpContext.Response.Cookies.Append(
            AuthCookie.RefreshNameFor(httpContext.Request),
            rotated.Token,
            AuthCookie.Options(httpContext.Request, rotated.ExpiresAt));

        return TypedResults.Ok(new LoginResponse
        {
            Username = user.Username,
            ExpiresAt = expiresAt
        });
    }

    private static async Task<NoContent> Logout(
        HttpContext httpContext,
        ClaimsPrincipal principal,
        RevokedTokenStore store,
        RefreshTokenStore refreshStore,
        CancellationToken ct)
    {
        // 访问令牌仍有效时加入黑名单，已过期则跳过
        var jti = principal.FindFirstValue(JwtRegisteredClaimNames.Jti);
        var hasRefreshToken = httpContext.Request.Cookies.TryGetValue(
                                  AuthCookie.RefreshNameFor(httpContext.Request), out var refreshToken)
                              && !string.IsNullOrEmpty(refreshToken);

        // 两个凭证都不存在时不写任何东西：无事可做，也避免跨站请求顺带清掉 Cookie
        if (string.IsNullOrEmpty(jti) && !hasRefreshToken) return TypedResults.NoContent();

        if (!string.IsNullOrEmpty(jti))
        {
            // 取访问令牌最长有效期作为记录过期时间，供后续清理
            var expiresAt = DateTime.UtcNow.AddMinutes(JwtDefaults.AccessTokenExpiresMinutes);
            await store.RevokeAsync(jti, expiresAt, ct);
        }

        // 刷新令牌一并吊销，避免登出后还能换发访问令牌
        if (hasRefreshToken) await refreshStore.RevokeAsync(refreshToken!, ct);

        DeleteAuthCookies(httpContext);

        return TypedResults.NoContent();
    }

    private static async Task<Results<NoContent, UnauthorizedHttpResult, ProblemHttpResult>> ResetPassword(
        ResetPasswordRequest request,
        ClaimsPrincipal principal,
        HttpContext httpContext,
        AuthService authService,
        CancellationToken ct)
    {
        var idValue = principal.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(idValue, out var userId)) return TypedResults.Unauthorized();

        if (!PasswordPolicy.IsValid(request.NewPassword) || string.IsNullOrEmpty(request.OldPassword))
            return TypedResults.Problem(statusCode: StatusCodes.Status400BadRequest);

        var user = await authService.FindByIdAsync(userId, ct);

        // 旧密码错误则拒绝，避免拿到 Token 的人直接改密码
        if (user is null || !BCrypt.Net.BCrypt.Verify(request.OldPassword, user.PasswordHash))
            return TypedResults.Unauthorized();

        // 密码版本 +1 让旧访问令牌立即失效，刷新令牌全部吊销，改密后必须重新登录
        await authService.ChangePasswordAsync(
            userId, user.PasswordVersion, request.NewPassword, ct);
        DeleteAuthCookies(httpContext);

        return TypedResults.NoContent();
    }

    private static async Task<Results<Ok<LoginResponse>, UnauthorizedHttpResult, ProblemHttpResult>>
        ChangeUsername(
            ChangeUsernameRequest request,
            ClaimsPrincipal principal,
            HttpContext httpContext,
            AuthService authService,
            AuthTokenService tokenService,
            CancellationToken ct)
    {
        var idValue = principal.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(idValue, out var userId)) return TypedResults.Unauthorized();

        var username = request.NewUsername?.Trim() ?? string.Empty;

        // 用户名不能为空、不能含空白字符，长度受数据库列（32）限制
        if (username.Length is 0 or > 32 || username.Any(char.IsWhiteSpace)
                                         || string.IsNullOrEmpty(request.Password))
            return TypedResults.Problem(statusCode: StatusCodes.Status400BadRequest);

        var user = await authService.FindByIdAsync(userId, ct);

        // 验证当前密码，避免拿到 Token 的人直接改用户名
        if (user is null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            return TypedResults.Unauthorized();

        if (!string.Equals(user.Username, username, StringComparison.Ordinal))
        {
            var taken = await authService.IsUsernameTakenAsync(username, userId, ct);

            if (taken) return TypedResults.Problem(statusCode: StatusCodes.Status409Conflict);

            await authService.ChangeUsernameAsync(userId, username, ct);
        }

        // 保留现有会话，只重签访问令牌让其中的用户名同步为新值
        var (token, expiresAt) = tokenService.GenerateToken(user.Id, username, user.PasswordVersion);

        httpContext.Response.Cookies.Append(
            AuthCookie.NameFor(httpContext.Request),
            token,
            AuthCookie.Options(httpContext.Request, expiresAt));

        return TypedResults.Ok(new LoginResponse
        {
            Username = username,
            ExpiresAt = expiresAt
        });
    }

    private static void DeleteAuthCookies(HttpContext httpContext)
    {
        AuthCookie.Delete(httpContext);
    }
}