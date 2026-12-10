using Atlas.Features.Auth;
using Atlas.Features.Probe.Contracts;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Atlas.Features.Probe;

public static class ProbeEndpoints
{
    public static IEndpointRouteBuilder MapProbeEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/probe").WithTags("Probe");

        // 首页匿名可读，浏览器探测被混合内容拦截时需要匿名回退；限流避免接口被当成内网扫描器
        group.MapPost("/", Probe)
            .AllowAnonymous()
            .RequireIpRateLimit(IpRateLimitPolicies.Probe);

        return endpoints;
    }

    private static async Task<Results<Ok<ProbeResponse>, ProblemHttpResult>> Probe(
        ProbeRequest request, ProbeService service, CancellationToken ct)
    {
        if (!ProbeService.TryNormalizeTarget(request.Url, out var target))
            return TypedResults.Problem(statusCode: StatusCodes.Status400BadRequest);

        return TypedResults.Ok(await service.ProbeAsync(target, ct));
    }
}
