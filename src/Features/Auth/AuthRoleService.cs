using System.Net;
using System.Net.NetworkInformation;

namespace Atlas.Features.Auth;

/// <summary>飞牛网关转发的用户身份，只有网关来源才可信</summary>
public readonly record struct GatewayUser(string UserId, bool IsAdmin);

/// <summary>转发前的对端地址快照，用于区分 Unix Socket、本机反代与端口直连</summary>
public readonly record struct PeerAddressSnapshot(IPAddress? Address);

/// <summary>飞牛统一网关的身份判定入口：管理员免密登录与只读访客都以此为准</summary>
public static class AuthRoleService
{
    public const string UserIdHeader = "X-Trim-Userid";
    public const string AdminHeader = "X-Trim-Isadmin";
    public const string UsernameHeader = "X-Trim-Username";

    /// <summary>在 ForwardedHeaders 改写 RemoteIpAddress 之前保存原始对端地址</summary>
    public const string PeerAddressItem = "atlas.original-peer-address";

    private static readonly Lazy<HashSet<IPAddress>> LocalAddresses = new(LoadLocalAddresses);

    public static bool IsGatewayRequest(HttpContext context)
    {
        var peer = GetPeerAddress(context);

        // Unix Socket 转发没有对端 IP
        if (peer is null) return true;

        // 远程访问经 NAS 本机反向代理转发，对端是本机回环或本机网卡地址；
        // 必须同时带上网关用户头，端口直连伪造该头不会被信任
        return IsLocalPeer(peer)
               && !string.IsNullOrWhiteSpace(context.Request.Headers[UserIdHeader]);
    }

    /// <summary>对端是否来自本机：Unix Socket、回环或本机网卡地址</summary>
    public static bool IsLocalPeer(IPAddress? peer)
    {
        if (peer is null) return true;
        if (IPAddress.IsLoopback(peer)) return true;

        var normalized = peer.IsIPv4MappedToIPv6 ? peer.MapToIPv4() : peer;
        return LocalAddresses.Value.Contains(normalized);
    }

    /// <summary>网关请求缺少用户头时返回 null，按未知身份处理，不套用任何会话</summary>
    public static GatewayUser? GetGatewayUser(HttpContext context)
    {
        if (!IsGatewayRequest(context)) return null;

        var userId = context.Request.Headers[UserIdHeader].ToString();
        if (string.IsNullOrWhiteSpace(userId)) return null;

        return new GatewayUser(
            userId,
            string.Equals(
                context.Request.Headers[AdminHeader].ToString(),
                "true",
                StringComparison.OrdinalIgnoreCase));
    }

    public static IPAddress? GetPeerAddress(HttpContext context)
    {
        return context.Items.TryGetValue(PeerAddressItem, out var value)
               && value is PeerAddressSnapshot snapshot
            ? snapshot.Address
            : context.Connection.RemoteIpAddress;
    }

    private static HashSet<IPAddress> LoadLocalAddresses()
    {
        var addresses = new HashSet<IPAddress>();

        try
        {
            foreach (var networkInterface in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (networkInterface.OperationalStatus != OperationalStatus.Up) continue;

                foreach (var unicast in networkInterface.GetIPProperties().UnicastAddresses)
                {
                    var address = unicast.Address;
                    addresses.Add(address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address);
                }
            }
        }
        catch
        {
            // 取不到网卡信息时只信任回环
        }

        return addresses;
    }
}
