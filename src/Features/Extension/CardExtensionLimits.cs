namespace Atlas.Features.Extension;

/// <summary>
///     扩展卡片包的大小上限。扩展只由管理员自己构建，
///     限制主要用于防止误传超大压缩包把磁盘写满
/// </summary>
public static class CardExtensionLimits
{
    /// <summary>20 MB</summary>
    public const long MaxArchiveBytes = 20L * 1024 * 1024;

    /// <summary>10 MB</summary>
    public const long MaxEntryBytes = 10L * 1024 * 1024;

    /// <summary>50 MB</summary>
    public const long MaxTotalUncompressedBytes = 50L * 1024 * 1024;

    public const int MaxEntries = 2000;
}
