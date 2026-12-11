using System.Text.Json;
using Atlas.Features.Docker;
using Atlas.Features.Fnos.Contracts;

namespace Atlas.Features.Fnos;

public sealed class FnosDiscoveryService
{
    private const string DefaultAppsRoot = "/var/apps";

    private readonly IConfiguration _configuration;
    private readonly DockerStatusService _docker;
    private readonly ILogger<FnosDiscoveryService> _logger;

    public FnosDiscoveryService(
        IConfiguration configuration,
        DockerStatusService docker,
        ILogger<FnosDiscoveryService> logger)
    {
        _configuration = configuration;
        _docker = docker;
        _logger = logger;
    }

    internal async Task<FnosTargetsResponse> GetAsync(
        bool dockerEnabled,
        string? dockerSocket,
        bool demo,
        CancellationToken ct)
    {
        // 演示站点匿名可登录，不能暴露宿主机真实清单
        if (demo) return new FnosTargetsResponse(false, false, [], []);

        var apps = DiscoverApps(ResolveAppsRoot());

        if (!dockerEnabled)
            return new FnosTargetsResponse(false, false, apps, []);

        var result = await _docker.GetContainerPortsAsync(dockerSocket, ct);
        var containers = result.Containers
            .Select(container => new FnosContainerInfo(
                container.Id,
                container.Id.Length > 12 ? container.Id[..12] : container.Id,
                container.Name,
                container.Image,
                container.State,
                BuildPorts(container.Ports)))
            .ToArray();

        return new FnosTargetsResponse(true, result.Available, apps, containers);
    }

    internal string ResolveAppsRoot()
    {
        var configured = _configuration["Fnos:AppsDirectory"];
        if (!string.IsNullOrWhiteSpace(configured)) return configured.Trim();

        // TRIM_APPDEST 可能指向 /vol1/@appcenter/{app}，用带 manifest 的目录定位应用根
        var appDest = Environment.GetEnvironmentVariable("TRIM_APPDEST");
        if (!string.IsNullOrWhiteSpace(appDest)
            && FindAppsRoot(appDest) is { } root)
            return root;

        return DefaultAppsRoot;
    }

    internal static string? FindAppsRoot(string appDest)
    {
        var current = Path.TrimEndingDirectorySeparator(appDest);

        while (!string.IsNullOrEmpty(current))
        {
            if (File.Exists(Path.Combine(current, "manifest")))
                return Path.GetDirectoryName(current);

            current = Path.GetDirectoryName(current);
        }

        return null;
    }

    internal FnosAppInfo[] DiscoverApps(string appsRoot)
    {
        if (!Directory.Exists(appsRoot)) return [];

        try
        {
            var apps = new List<FnosAppInfo>();
            foreach (var appDir in Directory.EnumerateDirectories(appsRoot))
            {
                // trim.* 是飞牛官方应用，走统一网关，没有可绑定的独立子域
                var appName = Path.GetFileName(appDir.TrimEnd(Path.DirectorySeparatorChar));
                if (appName.StartsWith("trim.", StringComparison.OrdinalIgnoreCase)) continue;

                try
                {
                    var info = ReadApp(appDir);
                    if (info is not null) apps.Add(info);
                }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
                {
                    _logger.LogDebug(e, "读取飞牛应用失败：{AppDir}", appDir);
                }
            }

            return [.. apps];
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            _logger.LogDebug(e, "扫描飞牛应用目录失败：{AppsRoot}", appsRoot);
            return [];
        }
    }

    internal static FnosAppInfo? ReadApp(string appDir)
    {
        var manifestPath = Path.Combine(appDir, "manifest");
        if (!File.Exists(manifestPath)) return null;

        var manifest = ReadManifest(manifestPath);
        var appName = Path.GetFileName(appDir.TrimEnd(Path.DirectorySeparatorChar));
        if (string.IsNullOrWhiteSpace(appName)) return null;

        var displayName = manifest.GetValueOrDefault("display_name");
        if (string.IsNullOrWhiteSpace(displayName)) displayName = appName;

        var uiDir = manifest.GetValueOrDefault("desktop_uidir");
        if (string.IsNullOrWhiteSpace(uiDir)) uiDir = "ui";

        var uiConfigPath = Path.Combine(appDir, "target", uiDir, "config");
        if (!File.Exists(uiConfigPath))
            uiConfigPath = Path.Combine(appDir, uiDir, "config");

        var entry = ReadUiEntry(uiConfigPath, manifest.GetValueOrDefault("desktop_applaunchname"));
        var gatewayPrefix = entry?.GatewayPrefix;
        var unifiedGateway =
            !string.IsNullOrWhiteSpace(gatewayPrefix)
            && !string.IsNullOrWhiteSpace(entry?.GatewaySocket);

        return new FnosAppInfo(
            appName,
            displayName,
            manifest.GetValueOrDefault("version"),
            entry is not null,
            unifiedGateway,
            string.IsNullOrWhiteSpace(gatewayPrefix) ? null : gatewayPrefix,
            entry?.Url);
    }

    internal static FnosContainerPortInfo[] BuildPorts(DockerApiPort[]? ports)
    {
        if (ports is null || ports.Length == 0) return [];

        return ports
            .Where(port => string.Equals(port.Type, "tcp", StringComparison.OrdinalIgnoreCase)
                           && port.PublicPort is > 0)
            .GroupBy(port => port.PublicPort!.Value)
            .OrderBy(group => group.Key)
            .Select((group, index) =>
            {
                var port = group.First();
                return new FnosContainerPortInfo(
                    index,
                    port.PrivatePort,
                    group.Key,
                    string.IsNullOrWhiteSpace(port.Ip) ? null : port.Ip);
            })
            .ToArray();
    }

    private static Dictionary<string, string> ReadManifest(string path)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in File.ReadLines(path))
        {
            var trimmed = line.Trim();
            if (trimmed.Length == 0 || trimmed.StartsWith('#')) continue;

            var index = trimmed.IndexOf('=');
            if (index <= 0) continue;

            result[trimmed[..index].Trim()] = trimmed[(index + 1)..].Trim();
        }

        return result;
    }

    private static UiEntry? ReadUiEntry(string path, string? preferredKey)
    {
        if (!File.Exists(path)) return null;

        using var document = JsonDocument.Parse(File.ReadAllText(path));
        if (!document.RootElement.TryGetProperty(".url", out var urls)
            || urls.ValueKind != JsonValueKind.Object)
            return null;

        JsonElement? selected = null;
        if (!string.IsNullOrWhiteSpace(preferredKey)
            && urls.TryGetProperty(preferredKey, out var preferred)
            && preferred.ValueKind == JsonValueKind.Object)
        {
            selected = preferred;
        }
        else
        {
            foreach (var property in urls.EnumerateObject())
            {
                if (property.Value.ValueKind != JsonValueKind.Object) continue;

                selected = property.Value;
                break;
            }
        }

        if (selected is not { } entry) return null;

        return new UiEntry(
            ReadString(entry, "gatewayPrefix"),
            ReadString(entry, "gatewaySocket"),
            ReadString(entry, "url"));
    }

    private static string? ReadString(JsonElement element, string property)
    {
        return element.TryGetProperty(property, out var value)
               && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
    }

    private sealed record UiEntry(
        string? GatewayPrefix,
        string? GatewaySocket,
        string? Url);
}
