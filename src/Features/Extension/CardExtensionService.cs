using System.IO.Compression;
using System.Text.Json;
using Atlas.Extensions;
using Atlas.Features.Extension.Contracts;

namespace Atlas.Features.Extension;

/// <summary>已安装扩展及其目录，备份导出需要原始目录来重新打包</summary>
public sealed record InstalledCardExtension(ExtensionInfo Info, string Directory);

/// <summary>
///     运行时卡片扩展的安装、卸载与列表。安装先把 zip 解到数据目录下的暂存区，
///     校验通过后再整体替换目标目录，避免半途失败留下不可用的扩展
/// </summary>
public sealed class CardExtensionService(AtlasPaths paths, ILogger<CardExtensionService> logger)
{
    public const string ManifestFileName = "card.json";
    private const string BackupEntryPrefix = "extensions/cards/";

    private static readonly HashSet<string> AllowedExtensions =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ".js", ".mjs", ".css", ".json",
            ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico",
            ".woff", ".woff2", ".ttf", ".otf",
            ".mp3", ".wav", ".ogg", ".m4a", ".wasm"
        };

    /// <summary>卡片类型名直接作为目录名与注册名，保持与内置卡片一致的 ASCII 风格</summary>
    internal static bool IsValidName(string name)
    {
        if (name.Length is 0 or > 64) return false;
        if (!char.IsAsciiLetter(name[0])) return false;

        foreach (var c in name)
            if (!char.IsAsciiLetterOrDigit(c) && c != '_' && c != '-')
                return false;

        return true;
    }

    public IReadOnlyList<InstalledCardExtension> ListInstalled()
    {
        var root = paths.CardExtensionsDirectory;
        if (!Directory.Exists(root)) return [];

        var list = new List<InstalledCardExtension>();
        foreach (var directory in Directory.EnumerateDirectories(root).Order())
        {
            var name = Path.GetFileName(directory);
            if (!TryReadInfo(directory, name, out var info)) continue;
            list.Add(new InstalledCardExtension(info, directory));
        }

        return list;
    }

    public async Task<ExtensionInfo> InstallAsync(IFormFile file, CancellationToken ct)
    {
        var tempPath = Path.Combine(
            Path.GetTempPath(), $"atlas-card-{Guid.NewGuid():N}.zip");

        try
        {
            await using (var target = File.Create(tempPath))
                await file.CopyToAsync(target, ct);

            await using var stream = File.OpenRead(tempPath);
            return await InstallAsync(stream, ct);
        }
        finally
        {
            if (File.Exists(tempPath)) File.Delete(tempPath);
        }
    }

    public async Task<ExtensionInfo> InstallAsync(
        Stream archiveStream, CancellationToken ct = default)
    {
        try
        {
            return await InstallCoreAsync(archiveStream, ct);
        }
        catch (InvalidDataException)
        {
            throw new InvalidRequestException("扩展包不是有效的 ZIP");
        }
    }

    private async Task<ExtensionInfo> InstallCoreAsync(
        Stream archiveStream, CancellationToken ct)
    {
        using var archive = new ZipArchive(archiveStream, ZipArchiveMode.Read, true);

        var files = CollectFiles(archive);
        var manifestEntry = files.FirstOrDefault(
            it => it.Path.Equals(ManifestFileName, StringComparison.OrdinalIgnoreCase));

        if (manifestEntry.Entry is null)
            throw new InvalidRequestException("扩展包根目录缺少 card.json");

        CardExtensionManifest? manifest;
        await using (var stream = manifestEntry.Entry.Open())
        {
            try
            {
                manifest = await JsonSerializer.DeserializeAsync(
                    stream,
                    CardExtensionJsonContext.Default.CardExtensionManifest,
                    ct);
            }
            catch (JsonException)
            {
                throw new InvalidRequestException("card.json 无法解析");
            }
        }

        if (manifest is null) throw new InvalidRequestException("card.json 无法解析");

        var info = ValidateManifest(manifest);
        var pathsInPackage = files
            .Select(it => it.Path)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        if (!pathsInPackage.Contains(info.Entry))
            throw new InvalidRequestException($"扩展包缺少入口文件：{info.Entry}");

        if (info.Style is not null && !pathsInPackage.Contains(info.Style))
            throw new InvalidRequestException($"扩展包缺少样式文件：{info.Style}");

        var stagingRoot = Path.Combine(paths.DataDirectory, ".extension-staging");
        Directory.CreateDirectory(stagingRoot);
        var staging = Path.Combine(stagingRoot, Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(staging);

        try
        {
            foreach (var (path, entry) in files)
            {
                ct.ThrowIfCancellationRequested();

                var destination = Path.Combine(
                    staging,
                    string.Join(Path.DirectorySeparatorChar, path.Split('/')));
                Directory.CreateDirectory(Path.GetDirectoryName(destination)!);

                await using var source = entry.Open();
                await using var target = File.Create(destination);
                await CopyWithLimitAsync(
                    source, target, CardExtensionLimits.MaxEntryBytes, ct);
            }

            Commit(staging, info.Name);
        }
        finally
        {
            if (Directory.Exists(staging)) Directory.Delete(staging, true);
        }

        return info;
    }

    public bool Uninstall(string name)
    {
        if (!IsValidName(name)) return false;

        var directory = Path.Combine(paths.CardExtensionsDirectory, name);

        try
        {
            if (!Directory.Exists(directory)) return false;
            Directory.Delete(directory, true);
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            throw new InvalidRequestException("扩展目录被占用，无法卸载");
        }
    }

    /// <summary>备份包中扩展包固定为 extensions/cards/&lt;name&gt;.zip</summary>
    public static string BackupEntryPath(string name)
    {
        return $"{BackupEntryPrefix}{name}.zip";
    }

    public static bool TryParseBackupEntry(string path, out string name)
    {
        name = string.Empty;

        var normalized = ZipArchiveSafety.NormalizeRelativePath(path);
        if (!normalized.StartsWith(BackupEntryPrefix, StringComparison.OrdinalIgnoreCase))
            return false;

        var rest = normalized[BackupEntryPrefix.Length..];
        if (rest.Contains('/') || !rest.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
            return false;

        var candidate = rest[..^4];
        if (!IsValidName(candidate)) return false;

        name = candidate;
        return true;
    }

    private List<(string Path, ZipArchiveEntry Entry)> CollectFiles(ZipArchive archive)
    {
        var files = new List<(string Path, ZipArchiveEntry Entry)>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var totalBytes = 0L;

        foreach (var entry in archive.Entries)
        {
            var path = ZipArchiveSafety.NormalizeRelativePath(entry.FullName);
            // 目录条目在解压时不需要单独创建
            if (path.Length == 0 || path.EndsWith('/')) continue;

            if (!IsSafePackagePath(path))
                throw new InvalidRequestException($"扩展包中存在非法路径：{path}");

            if (!AllowedExtensions.Contains(Path.GetExtension(path)))
                throw new InvalidRequestException($"扩展包中存在不支持的文件类型：{path}");

            if (entry.Length > CardExtensionLimits.MaxEntryBytes)
                throw new InvalidRequestException($"扩展包中的文件过大：{path}");

            totalBytes += entry.Length;
            if (totalBytes > CardExtensionLimits.MaxTotalUncompressedBytes)
                throw new InvalidRequestException("扩展包解压后过大");

            if (!seen.Add(path))
                throw new InvalidRequestException($"扩展包中存在重复文件：{path}");

            files.Add((path, entry));
            if (files.Count > CardExtensionLimits.MaxEntries)
                throw new InvalidRequestException("扩展包文件数量过多");
        }

        return files;
    }

    private static bool IsSafePackagePath(string path)
    {
        if (!ZipArchiveSafety.IsSafeRelativePath(path)) return false;

        return path.Split('/').All(ZipArchiveSafety.IsSafeFileName);
    }

    private static ExtensionInfo ValidateManifest(CardExtensionManifest manifest)
    {
        var name = (manifest.Name ?? string.Empty).Trim();
        if (!IsValidName(name))
            throw new InvalidRequestException("card.json 中的 name 不合法");

        var apiVersion = manifest.ApiVersion == 0 ? 1 : manifest.ApiVersion;
        if (apiVersion != 1)
            throw new InvalidRequestException($"不支持的 apiVersion：{apiVersion}");

        var entry = NormalizePackagePath(manifest.Entry, "index.js");
        if (!IsSafePackagePath(entry))
            throw new InvalidRequestException($"入口文件路径不合法：{entry}");

        string? style = null;
        if (!string.IsNullOrWhiteSpace(manifest.Style))
        {
            style = NormalizePackagePath(manifest.Style, string.Empty);
            if (!IsSafePackagePath(style))
                throw new InvalidRequestException($"样式文件路径不合法：{style}");
        }

        var version = string.IsNullOrWhiteSpace(manifest.Version)
            ? "0.0.0"
            : manifest.Version.Trim();
        if (version.Length > 64) version = version[..64];

        return new ExtensionInfo(
            name,
            string.IsNullOrWhiteSpace(manifest.Label) ? name : manifest.Label.Trim(),
            version,
            TrimToNull(manifest.Author),
            TrimToNull(manifest.Description),
            apiVersion,
            entry,
            style);
    }

    private static string NormalizePackagePath(string? path, string fallback)
    {
        return string.IsNullOrWhiteSpace(path)
            ? fallback
            : ZipArchiveSafety.NormalizeRelativePath(path.Trim());
    }

    private static string? TrimToNull(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private bool TryReadInfo(string directory, string name, out ExtensionInfo info)
    {
        info = null!;

        try
        {
            var manifestPath = Path.Combine(directory, ManifestFileName);
            if (!File.Exists(manifestPath)) return false;

            using var stream = File.OpenRead(manifestPath);
            var manifest = JsonSerializer.Deserialize(
                stream, CardExtensionJsonContext.Default.CardExtensionManifest);

            if (manifest is null) return false;

            info = ValidateManifest(manifest);
            if (!info.Name.Equals(name, StringComparison.Ordinal)) return false;

            var entryPath = Path.Combine(
                directory,
                string.Join(Path.DirectorySeparatorChar, info.Entry.Split('/')));
            return File.Exists(entryPath);
        }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException)
        {
            logger.LogWarning(e, "读取扩展卡片 {Name} 的 card.json 失败", name);
            return false;
        }
        catch (InvalidRequestException)
        {
            return false;
        }
    }

    private void Commit(string staging, string name)
    {
        var cardsRoot = paths.CardExtensionsDirectory;
        Directory.CreateDirectory(cardsRoot);

        var target = Path.Combine(cardsRoot, name);
        var trashRoot = Path.Combine(paths.DataDirectory, ".extension-staging");
        Directory.CreateDirectory(trashRoot);

        string? backup = null;
        if (Directory.Exists(target))
        {
            backup = Path.Combine(trashRoot, $"old-{Guid.NewGuid():N}");
            Directory.Move(target, backup);
        }

        try
        {
            Directory.Move(staging, target);
        }
        catch
        {
            if (backup is not null && !Directory.Exists(target))
                Directory.Move(backup, target);
            throw;
        }

        if (backup is null) return;

        try
        {
            Directory.Delete(backup, true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // 旧版本已不再被引用，清理失败不影响新版本使用
        }
    }

    /// <summary>按实际写入字节数限制单个文件，防止 ZIP 头部声明的大小造假</summary>
    private static async Task CopyWithLimitAsync(
        Stream source, Stream target, long limit, CancellationToken ct)
    {
        var buffer = new byte[81920];
        var total = 0L;

        while (true)
        {
            var read = await source.ReadAsync(buffer, ct);
            if (read == 0) break;

            total += read;
            if (total > limit) throw new InvalidRequestException("扩展包中的文件过大");

            await target.WriteAsync(buffer.AsMemory(0, read), ct);
        }
    }
}
