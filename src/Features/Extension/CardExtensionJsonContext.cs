using System.Text.Json.Serialization;
using Atlas.Features.Extension.Contracts;

namespace Atlas.Features.Extension;

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(CardExtensionManifest))]
[JsonSerializable(typeof(ExtensionInfo))]
[JsonSerializable(typeof(List<ExtensionInfo>))]
// OpenAPI 生成安装接口的请求体 schema 时需要 IFormFile 的 JsonTypeInfo，AOT 下必须显式声明
[JsonSerializable(typeof(IFormFile))]
internal partial class CardExtensionJsonContext : JsonSerializerContext;

public static class CardExtensionJsonContextRegistration
{
    public static IServiceCollection AddCardExtensionJsonContext(this IServiceCollection services)
    {
        services.ConfigureHttpJsonOptions(o =>
            o.SerializerOptions.TypeInfoResolverChain.Insert(0, CardExtensionJsonContext.Default));
        return services;
    }
}
