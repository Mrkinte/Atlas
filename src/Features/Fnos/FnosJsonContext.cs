using System.Text.Json.Serialization;
using Atlas.Features.Fnos.Contracts;

namespace Atlas.Features.Fnos;

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(FnosTargetsResponse))]
internal partial class FnosJsonContext : JsonSerializerContext;

public static class FnosJsonContextRegistration
{
    public static IServiceCollection AddFnosJsonContext(this IServiceCollection services)
    {
        services.ConfigureHttpJsonOptions(o =>
            o.SerializerOptions.TypeInfoResolverChain.Insert(0, FnosJsonContext.Default));
        return services;
    }
}
