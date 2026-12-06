namespace Atlas.Features.Extension.Contracts;

public sealed class CardExtensionManifest
{
    public string Name { get; set; } = string.Empty;

    public string? Label { get; set; }

    public string? Version { get; set; }

    public string? Author { get; set; }

    public string? Description { get; set; }

    /// <summary>宿主运行时契约版本，目前只支持 1</summary>
    public int ApiVersion { get; set; } = 1;

    public string? Entry { get; set; }

    public string? Style { get; set; }
}
