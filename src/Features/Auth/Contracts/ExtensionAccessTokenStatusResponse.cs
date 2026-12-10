namespace Atlas.Features.Auth.Contracts;

public class ExtensionAccessTokenStatusResponse
{
    /// <summary>令牌签名尾部 12 位，仅用于展示；未生成时为 null</summary>
    public string? Prefix { get; set; }

    public DateTime? ExpiresAt { get; set; }
}
