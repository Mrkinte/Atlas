namespace Atlas.Features.Fnos.Contracts;

public sealed record FnosTargetsResponse(
    bool DockerEnabled,
    bool DockerAvailable,
    FnosAppInfo[] Apps,
    FnosContainerInfo[] Containers);

public sealed record FnosAppInfo(
    string AppName,
    string DisplayName,
    string? Version,
    bool HasWebEntry,
    bool UnifiedGateway,
    string? GatewayPrefix,
    string? UiUrl);

public sealed record FnosContainerInfo(
    string Id,
    string ShortId,
    string Name,
    string Image,
    string State,
    FnosContainerPortInfo[] Ports);

public sealed record FnosContainerPortInfo(
    int Index,
    int PrivatePort,
    int PublicPort,
    string? Ip);
