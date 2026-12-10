namespace Atlas.Features.Auth.Contracts;

/// <summary>网关来源诊断，仅在 /api/auth/status?debug=1 时返回</summary>
public class GatewayDebugInfo
{
    public bool GatewayRequest { get; set; }

    public bool ViaSocket { get; set; }

    public bool ViaLoopback { get; set; }

    /// <summary>对端是本机地址（回环或本机网卡）</summary>
    public bool PeerIsLocal { get; set; }

    /// <summary>ForwardedHeaders 改写前的对端地址</summary>
    public string? PeerIp { get; set; }

    /// <summary>当前生效的客户端地址</summary>
    public string? ClientIp { get; set; }

    public bool HasUserHeader { get; set; }

    public string? IsAdminHeader { get; set; }

    public string? UsernameHeader { get; set; }

    public string? Scheme { get; set; }

    public string? Host { get; set; }

    public string? PathBase { get; set; }
}
