namespace Atlas.Features.Auth;

/// <summary>
///     扩展令牌只允许读写卡片、抓取站点图标与校验身份，其余接口一律拒绝，
///     避免长期令牌等同于管理员口令
/// </summary>
public static class ExtensionTokenScopeMiddleware
{
    public static IApplicationBuilder UseExtensionTokenScope(this IApplicationBuilder app)
    {
        return app.Use(async (context, next) =>
        {
            var scoped = context.User.HasClaim(
                JwtDefaults.ExtensionScopeClaim, JwtDefaults.ExtensionScopeCards);

            if (scoped && !IsAllowed(context.Request))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            await next(context);
        });
    }

    private static bool IsAllowed(HttpRequest request)
    {
        return request.Path.StartsWithSegments("/api/cards")
               || request.Path.StartsWithSegments("/api/auth/status")
               // 保存卡片时会顺带抓取站点图标，仅放行该接口，不放开整个图片资源组
               || request.Path.StartsWithSegments("/api/images/favicon");
    }
}
