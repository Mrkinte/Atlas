namespace Atlas.Features.Auth.Contracts;

public class AuthStatusResponse
{
    public bool IsAuthenticated { get; set; }

    public string? Username { get; set; }

    /// <summary>服务端部署形态为飞牛网关，前端据此隐藏 HTTPS 设置等已禁用能力</summary>
    public bool GatewayMode { get; set; }

    /// <summary>网关转发的规范域名（不含端口），前端拼远程访问地址时优先使用</summary>
    public string? RemoteAccessHost { get; set; }

    /// <summary>诊断信息，仅在请求带 debug=1 时返回</summary>
    public GatewayDebugInfo? Gateway { get; set; }
}