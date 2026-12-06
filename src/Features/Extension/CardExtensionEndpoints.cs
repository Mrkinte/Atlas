using Atlas.Extensions;
using Atlas.Features.Extension.Contracts;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Atlas.Features.Extension;

public static class CardExtensionEndpoints
{
    public static IEndpointRouteBuilder MapCardExtensionEndpoints(
        this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/extensions/cards")
            .WithTags("CardExtensions");

        // 首页对匿名用户开放，扩展列表与扩展脚本都要允许匿名读取
        group.MapGet("/", ListExtensions).AllowAnonymous();
        group.MapPost("/", InstallExtension).RequireAuthorization().DisableAntiforgery();
        group.MapDelete("/{name}", UninstallExtension).RequireAuthorization();

        return endpoints;
    }

    private static Ok<List<ExtensionInfo>> ListExtensions(
        CardExtensionService service)
    {
        var extensions = service.ListInstalled()
            .Select(it => it.Info)
            .ToList();
        return TypedResults.Ok(extensions);
    }

    private static async Task<Results<Ok<ExtensionInfo>, ProblemHttpResult>> InstallExtension(
        IFormFile? file, CardExtensionService service, CancellationToken ct)
    {
        if (file is null || file.Length == 0)
            return ProblemResults.InvalidRequest("请选择扩展包文件");

        if (file.Length > CardExtensionLimits.MaxArchiveBytes)
            return ProblemResults.InvalidRequest("扩展包不能超过 20 MB");

        try
        {
            return TypedResults.Ok(await service.InstallAsync(file, ct));
        }
        catch (InvalidRequestException e)
        {
            return ProblemResults.InvalidRequest(e.Message);
        }
    }

    private static Results<NoContent, ProblemHttpResult> UninstallExtension(
        string name, CardExtensionService service)
    {
        if (!CardExtensionService.IsValidName(name))
            return ProblemResults.InvalidRequest("扩展名称不合法");

        try
        {
            return service.Uninstall(name)
                ? TypedResults.NoContent()
                : TypedResults.Problem(statusCode: StatusCodes.Status404NotFound);
        }
        catch (InvalidRequestException e)
        {
            return ProblemResults.InvalidRequest(e.Message);
        }
    }
}
