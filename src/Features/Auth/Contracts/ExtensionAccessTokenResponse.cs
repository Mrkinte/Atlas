namespace Atlas.Features.Auth.Contracts;

public class ExtensionAccessTokenResponse
{
    public string Token { get; set; } = string.Empty;

    public DateTime ExpiresAt { get; set; }
}
