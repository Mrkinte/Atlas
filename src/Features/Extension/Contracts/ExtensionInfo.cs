namespace Atlas.Features.Extension.Contracts;

/// <summary>已安装扩展卡片的元数据，前端据此注入入口脚本</summary>
public sealed record ExtensionInfo(
    string Name,
    string Label,
    string Version,
    string? Author,
    string? Description,
    int ApiVersion,
    string Entry,
    string? Style);
