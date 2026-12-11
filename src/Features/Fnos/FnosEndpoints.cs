using Atlas.Features.Demo;
using Atlas.Features.Fnos.Contracts;
using Atlas.Features.Settings;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Atlas.Features.Fnos;

public static class FnosEndpoints
{
    public static IEndpointRouteBuilder MapFnosEndpoints(
        this IEndpointRouteBuilder endpoints,
        bool debug = false)
    {
        var group = endpoints.MapGroup("/api/fnos").WithTags("Fnos");

        var targets = group.MapGet("/targets", GetTargets);
        if (debug) targets.AllowAnonymous();
        else targets.RequireAuthorization();

        return endpoints;
    }

    private static async Task<Ok<FnosTargetsResponse>> GetTargets(
        FnosDiscoveryService discovery,
        SettingsService settingsService,
        DemoMode demo,
        CancellationToken ct)
    {
        var settings = await settingsService.GetAsync(ct);
        var response = await discovery.GetAsync(
            settings.DockerEnabled, settings.DockerSocket, demo.Enabled, ct);

        return TypedResults.Ok(response);
    }
}
