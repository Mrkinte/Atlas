using System.Text.Json.Serialization;
using Atlas.Features.Probe.Contracts;

namespace Atlas.Features.Probe;

[JsonSerializable(typeof(ProbeRequest))]
[JsonSerializable(typeof(ProbeResponse))]
internal partial class ProbeJsonContext : JsonSerializerContext;

public static class ProbeJsonContextRegistration
{
    public static IServiceCollection AddProbeJsonContext(this IServiceCollection services)
    {
        services.ConfigureHttpJsonOptions(o =>
            o.SerializerOptions.TypeInfoResolverChain.Insert(0, ProbeJsonContext.Default));
        return services;
    }
}
