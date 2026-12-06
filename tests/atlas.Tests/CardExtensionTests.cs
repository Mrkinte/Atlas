using System.IO.Compression;
using System.Text.Json.Nodes;
using Atlas.Extensions;
using Atlas.Features.Extension;
using Atlas.Tests.TestSupport;

namespace Atlas.Tests;

/// <summary>
///     卡片扩展的安装、替换、卸载，以及备份内嵌包的导出与恢复
/// </summary>
public class CardExtensionTests
{
    private const string DefaultManifest = """
        {"name":"DemoCard","label":"演示卡片","version":"1.2.0","apiVersion":1,"entry":"index.js","style":"style.css","author":"atlas"}
        """;

    [Fact]
    public async Task 安装后列出扩展并写入独立目录()
    {
        using var host = new TestHost();

        var info = await host.Extensions.InstallAsync(new MemoryStream(CreatePackage()));

        Assert.Equal("DemoCard", info.Name);
        Assert.Equal("演示卡片", info.Label);
        Assert.Equal("1.2.0", info.Version);
        Assert.Equal("atlas", info.Author);
        Assert.Equal(1, info.ApiVersion);
        Assert.Equal("index.js", info.Entry);
        Assert.Equal("style.css", info.Style);

        var installed = Assert.Single(host.Extensions.ListInstalled());
        Assert.Equal(info, installed.Info);
        Assert.Equal(
            Path.Combine(host.Paths.CardExtensionsDirectory, "DemoCard"),
            installed.Directory);
        Assert.True(File.Exists(Path.Combine(installed.Directory, "card.json")));
        Assert.True(File.Exists(Path.Combine(installed.Directory, "index.js")));
        Assert.True(File.Exists(Path.Combine(installed.Directory, "style.css")));
    }

    [Fact]
    public async Task 重复安装同名扩展会整体替换旧目录()
    {
        using var host = new TestHost();
        await host.Extensions.InstallAsync(
            new MemoryStream(CreatePackage(extraFiles: [("old.js", "old")])));

        await host.Extensions.InstallAsync(new MemoryStream(CreatePackage()));

        var installed = Assert.Single(host.Extensions.ListInstalled());
        Assert.Equal("1.2.0", installed.Info.Version);
        Assert.False(File.Exists(Path.Combine(installed.Directory, "old.js")));
    }

    [Fact]
    public async Task 卸载删除目录且重复卸载返回失败()
    {
        using var host = new TestHost();
        await host.Extensions.InstallAsync(new MemoryStream(CreatePackage()));

        Assert.True(host.Extensions.Uninstall("DemoCard"));
        Assert.Empty(host.Extensions.ListInstalled());
        Assert.False(Directory.Exists(
            Path.Combine(host.Paths.CardExtensionsDirectory, "DemoCard")));

        Assert.False(host.Extensions.Uninstall("DemoCard"));
    }

    [Fact]
    public async Task 非法扩展包被拒绝且不留下任何目录()
    {
        using var host = new TestHost();

        var cases = new (byte[] Package, string Message)[]
        {
            (new byte[] { 1, 2, 3 }, "不是有效的 ZIP"),
            (TestZip.CreateArchive(("index.js", TestZip.Utf8("x"))), "缺少 card.json"),
            (CreatePackage(ManifestWith(name: "../DemoCard")), "name 不合法"),
            (CreatePackage(extraFiles: [("../evil.js", "evil")]), "非法路径"),
            (CreatePackage(extraFiles: [("payload.html", "<html>")]), "不支持的文件类型"),
            (CreatePackage(ManifestWith(entry: "missing.js")), "缺少入口文件"),
            (CreatePackage(ManifestWith(apiVersion: 2)), "不支持的 apiVersion"),
            (CreatePackage(extraFiles: [("card.json", "{}")]), "重复文件")
        };

        foreach (var (package, message) in cases)
        {
            var error = await Assert.ThrowsAsync<InvalidRequestException>(() =>
                host.Extensions.InstallAsync(new MemoryStream(package)));
            Assert.Contains(message, error.Message);
        }

        Assert.Empty(host.Extensions.ListInstalled());
    }

    [Fact]
    public async Task 非法包不会破坏已安装版本()
    {
        using var host = new TestHost();
        await host.Extensions.InstallAsync(new MemoryStream(CreatePackage()));

        var error = await Assert.ThrowsAsync<InvalidRequestException>(() =>
            host.Extensions.InstallAsync(
                new MemoryStream(CreatePackage(ManifestWith(entry: "missing.js")))));
        Assert.Contains("缺少入口文件", error.Message);

        var installed = Assert.Single(host.Extensions.ListInstalled());
        Assert.True(File.Exists(Path.Combine(installed.Directory, "index.js")));
    }

    [Fact]
    public async Task 备份导出内嵌扩展包且恢复后重新安装()
    {
        using var host = new TestHost();
        host.InitializeSchema();
        await host.Extensions.InstallAsync(new MemoryStream(CreatePackage()));

        byte[] archive;
        await using (var export = await host.Backup.CreateExportArchiveAsync())
        {
            using var copy = new MemoryStream();
            await export.CopyToAsync(copy);
            archive = copy.ToArray();
        }

        using (var outer = new ZipArchive(new MemoryStream(archive), ZipArchiveMode.Read))
        {
            Assert.NotNull(outer.GetEntry("extensions/cards/DemoCard.zip"));

            using var manifestStream = outer.GetEntry(TestZip.ManifestEntryName)!.Open();
            var manifest = JsonNode.Parse(manifestStream)!;
            var extension = Assert.Single(manifest["extensions"]!.AsArray());

            Assert.Equal("DemoCard", extension!["name"]!.GetValue<string>());
            Assert.Equal("1.2.0", extension["version"]!.GetValue<string>());
        }

        var inspect = await host.Backup.InspectAsync(TestZip.ToFormFile(archive));
        Assert.Equal(1, inspect.Extensions);

        Assert.True(host.Extensions.Uninstall("DemoCard"));
        Assert.Empty(host.Extensions.ListInstalled());

        var response = await host.Backup.RestoreAsync(TestZip.ToFormFile(archive));

        Assert.Equal(1, response.Extensions);
        Assert.Empty(response.ExtensionErrors);
        Assert.True(File.Exists(Path.Combine(
            host.Paths.CardExtensionsDirectory, "DemoCard", "index.js")));
    }

    [Fact]
    public async Task 恢复时损坏的扩展包不阻断备份恢复并返回错误()
    {
        using var host = new TestHost();
        host.InitializeSchema();

        var badPackage = TestZip.CreateArchive(("index.js", TestZip.Utf8("x")));
        var zip = TestZip.CreateArchive(
            (TestZip.ManifestEntryName, TestZip.Utf8(TestZip.MinimalManifest)),
            (CardExtensionService.BackupEntryPath("BadCard"), badPackage));

        var response = await host.Backup.RestoreAsync(TestZip.ToFormFile(zip));

        Assert.Equal(0, response.Extensions);
        var error = Assert.Single(response.ExtensionErrors);
        Assert.Contains("BadCard", error);
        Assert.Contains("缺少 card.json", error);
        Assert.False(Directory.Exists(
            Path.Combine(host.Paths.CardExtensionsDirectory, "BadCard")));
    }

    [Theory]
    [InlineData("extensions/cards/DemoCard.zip", true, "DemoCard")]
    [InlineData("extensions/cards/sub/DemoCard.zip", false, "")]
    [InlineData("extensions/cards/DemoCard.js", false, "")]
    [InlineData("extensions/cards/../DemoCard.zip", false, "")]
    [InlineData("uploads/images/a.png", false, "")]
    public void 备份扩展条目只接受固定层级(string path, bool expected, string name)
    {
        Assert.Equal(expected, CardExtensionService.TryParseBackupEntry(path, out var actual));
        Assert.Equal(name, actual);
    }

    private static string ManifestWith(
        string name = "DemoCard",
        string entry = "index.js",
        int apiVersion = 1)
    {
        return $$"""
            {"name":"{{name}}","label":"演示","version":"1.0.0","apiVersion":{{apiVersion}},"entry":"{{entry}}","style":"style.css"}
            """;
    }

    private static byte[] CreatePackage(
        string manifest = DefaultManifest,
        (string Name, string Content)[]? extraFiles = null)
    {
        var entries = new List<(string Name, byte[] Content)>
        {
            ("card.json", TestZip.Utf8(manifest)),
            ("index.js", TestZip.Utf8("AtlasCardRuntime.register({});")),
            ("style.css", TestZip.Utf8(".demo{color:red}"))
        };

        if (extraFiles is not null)
            entries.AddRange(extraFiles.Select(it => (it.Name, TestZip.Utf8(it.Content))));

        return TestZip.CreateArchive(entries.ToArray());
    }
}
