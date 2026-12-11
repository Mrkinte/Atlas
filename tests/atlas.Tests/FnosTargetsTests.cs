using Atlas.Features.Docker;
using Atlas.Features.Fnos;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Atlas.Tests;

public class FnosTargetsTests
{
    [Fact]
    public void 注册统一网关的应用会返回网关前缀()
    {
        using var temp = new TempDirectory();
        WriteApp(
            temp.Path,
            "atlas-fnos",
            """
            appname=atlas-fnos
            display_name=Atlas
            version=1.6.1
            desktop_uidir=ui
            desktop_applaunchname=atlas-fnos.Application
            """,
            """
            {
              ".url": {
                "atlas-fnos.Application": {
                  "title": "Atlas",
                  "gatewayPrefix": "/app/atlas-fnos",
                  "gatewaySocket": "app.sock",
                  "url": "/app/atlas-fnos"
                }
              }
            }
            """);

        var app = Assert.Single(CreateService(temp.Path).DiscoverApps(temp.Path));

        Assert.Equal("atlas-fnos", app.AppName);
        Assert.Equal("Atlas", app.DisplayName);
        Assert.True(app.HasWebEntry);
        Assert.True(app.UnifiedGateway);
        Assert.Equal("/app/atlas-fnos", app.GatewayPrefix);
        Assert.Equal("/app/atlas-fnos", app.UiUrl);
    }

    [Fact]
    public void 未注册统一网关的应用按子域处理()
    {
        using var temp = new TempDirectory();
        WriteApp(
            temp.Path,
            "qBittorrent",
            """
            appname=qBittorrent
            display_name=qBittorrent
            version=4.6.0
            """,
            """
            {
              ".url": {
                "qBittorrent.main": {
                  "title": "qBittorrent",
                  "protocol": "http",
                  "port": "8080",
                  "url": "/"
                }
              }
            }
            """);

        var app = Assert.Single(CreateService(temp.Path).DiscoverApps(temp.Path));

        Assert.True(app.HasWebEntry);
        Assert.False(app.UnifiedGateway);
        Assert.Null(app.GatewayPrefix);
    }

    [Fact]
    public void 没有入口配置的应用仍然返回()
    {
        using var temp = new TempDirectory();
        WriteApp(temp.Path, "cli-app", "appname=cli-app\n", uiConfig: null);

        var app = Assert.Single(CreateService(temp.Path).DiscoverApps(temp.Path));

        Assert.Equal("cli-app", app.DisplayName);
        Assert.False(app.HasWebEntry);
        Assert.False(app.UnifiedGateway);
        Assert.Null(app.GatewayPrefix);
    }

    [Fact]
    public void 损坏的应用配置会被跳过()
    {
        using var temp = new TempDirectory();
        WriteApp(temp.Path, "broken", "not-a-valid-line\n", "{ invalid json");

        var apps = CreateService(temp.Path).DiscoverApps(temp.Path);

        Assert.Empty(apps);
    }

    [Fact]
    public void 端口按公网端口升序去重并编号()
    {
        var ports = new[]
        {
            new DockerApiPort
            {
                PublicPort = 8443, PrivatePort = 443, Type = "tcp", Ip = "0.0.0.0"
            },
            new DockerApiPort
            {
                PublicPort = 8080, PrivatePort = 80, Type = "tcp", Ip = "0.0.0.0"
            },
            new DockerApiPort
            {
                PublicPort = 8080, PrivatePort = 80, Type = "tcp", Ip = "::"
            },
            new DockerApiPort
            {
                PublicPort = 9090, PrivatePort = 90, Type = "udp"
            },
            new DockerApiPort
            {
                PrivatePort = 9000, Type = "tcp"
            }
        };

        var result = FnosDiscoveryService.BuildPorts(ports);

        Assert.Equal(2, result.Length);
        Assert.Equal(0, result[0].Index);
        Assert.Equal(8080, result[0].PublicPort);
        Assert.Equal(80, result[0].PrivatePort);
        Assert.Equal(1, result[1].Index);
        Assert.Equal(8443, result[1].PublicPort);
    }

    [Fact]
    public async Task Docker关闭时不探测容器()
    {
        using var temp = new TempDirectory();
        var service = CreateService(temp.Path);

        var response = await service.GetAsync(
            dockerEnabled: false,
            dockerSocket: null,
            demo: false,
            CancellationToken.None);

        Assert.False(response.DockerEnabled);
        Assert.False(response.DockerAvailable);
        Assert.Empty(response.Containers);
    }

    [Fact]
    public async Task 演示模式返回空清单()
    {
        using var temp = new TempDirectory();
        WriteApp(temp.Path, "atlas-fnos", "appname=atlas-fnos\n", uiConfig: null);
        var service = CreateService(temp.Path);

        var response = await service.GetAsync(
            dockerEnabled: true,
            dockerSocket: null,
            demo: true,
            CancellationToken.None);

        Assert.False(response.DockerEnabled);
        Assert.False(response.DockerAvailable);
        Assert.Empty(response.Apps);
        Assert.Empty(response.Containers);
    }

    [Fact]
    public void 官方应用不返回()
    {
        using var temp = new TempDirectory();
        WriteApp(temp.Path, "trim.photos", "appname=trim.photos\n", uiConfig: null);
        WriteApp(temp.Path, "my-app", "appname=my-app\n", uiConfig: null);

        var apps = CreateService(temp.Path).DiscoverApps(temp.Path);

        var app = Assert.Single(apps);
        Assert.Equal("my-app", app.AppName);
    }

    [Fact]
    public void 从应用自己的目录向上定位应用根目录()
    {
        using var temp = new TempDirectory();
        var appDir = Path.Combine(temp.Path, "atlas-fnos");
        var targetDir = Path.Combine(appDir, "target");
        Directory.CreateDirectory(targetDir);
        File.WriteAllText(Path.Combine(appDir, "manifest"), "appname=atlas-fnos\n");

        Assert.Equal(temp.Path, FnosDiscoveryService.FindAppsRoot(targetDir));
        Assert.Equal(
            temp.Path,
            FnosDiscoveryService.FindAppsRoot(targetDir + Path.DirectorySeparatorChar));
        Assert.Null(
            FnosDiscoveryService.FindAppsRoot(Path.Combine(temp.Path, "plain-target")));
    }

    private static FnosDiscoveryService CreateService(string appsRoot)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Fnos:AppsDirectory"] = appsRoot
            })
            .Build();

        var docker = new DockerStatusService(
            configuration, NullLogger<DockerStatusService>.Instance);

        return new FnosDiscoveryService(
            configuration, docker, NullLogger<FnosDiscoveryService>.Instance);
    }

    private static void WriteApp(
        string appsRoot,
        string appName,
        string manifest,
        string? uiConfig)
    {
        var appDir = Path.Combine(appsRoot, appName);
        var uiDir = Path.Combine(appDir, "target", "ui");
        Directory.CreateDirectory(uiDir);
        File.WriteAllText(Path.Combine(appDir, "manifest"), manifest);

        if (uiConfig is not null)
            File.WriteAllText(Path.Combine(uiDir, "config"), uiConfig);
    }

    private sealed class TempDirectory : IDisposable
    {
        public TempDirectory()
        {
            Path = System.IO.Path.Combine(
                System.IO.Path.GetTempPath(),
                "atlas-fnos-tests",
                Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(Path);
        }

        public string Path { get; }

        public void Dispose()
        {
            try
            {
                Directory.Delete(Path, recursive: true);
            }
            catch (IOException)
            {
            }
        }
    }
}
