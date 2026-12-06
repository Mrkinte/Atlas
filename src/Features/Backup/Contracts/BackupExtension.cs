namespace Atlas.Features.Backup.Contracts;

/// <summary>备份中的扩展卡片包，实际 ZIP 位于 extensions/cards/&lt;name&gt;.zip</summary>
public sealed record BackupExtension(string Name, string Version);
