using System.Diagnostics;
using System.Net;
using Atlas.Features.Probe.Contracts;

namespace Atlas.Features.Probe;

/// <summary>
///     由 Atlas 所在主机发起一次 HEAD 请求，供前端在混合内容拦截等无法自行探测的场景下兜底。
///     结果只代表主机到目标的可达性，不代表访问者设备能直接访问
/// </summary>
public sealed class ProbeService(IHttpClientFactory httpClientFactory)
{
    public const string HttpClientName = "probe";

    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(5);

    private const string UserAgent = "Mozilla/5.0 (compatible; AtlasProbe/1.0)";

    public static bool TryNormalizeTarget(string? value, out Uri target)
    {
        target = null!;

        if (string.IsNullOrWhiteSpace(value)) return false;

        if (!Uri.TryCreate(value.Trim(), UriKind.Absolute, out var parsed)) return false;

        if (parsed.Scheme != Uri.UriSchemeHttp && parsed.Scheme != Uri.UriSchemeHttps)
            return false;

        // 端点匿名，禁止把云主机元数据地址当成探测目标
        var host = parsed.DnsSafeHost;
        if (IsLinkLocal(host) || host == "metadata.google.internal")
            return false;

        target = parsed;
        return true;
    }

    public async Task<ProbeResponse> ProbeAsync(Uri target, CancellationToken ct)
    {
        using var client = httpClientFactory.CreateClient(HttpClientName);
        client.Timeout = Timeout;
        client.DefaultRequestHeaders.UserAgent.ParseAdd(UserAgent);

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Head, target);
            var startedAt = Stopwatch.GetTimestamp();

            // 只要收到响应就算可达：不少服务对 HEAD 返回 404/405，仍说明端口和 HTTP 服务是通的
            using var response = await client.SendAsync(
                request, HttpCompletionOption.ResponseHeadersRead, ct);

            // 飞牛网关拒绝未登录请求会返回 401/403 或 200 + "invalid token"，都不是服务离线
            if (IsFnRemoteHost(target) && response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                return new ProbeResponse { Reachable = false, Reason = "auth" };

            if (await IsGatewayAuthRejectedAsync(client, target, response, ct))
                return new ProbeResponse { Reachable = false, Reason = "auth" };

            return new ProbeResponse
            {
                Reachable = true,
                LatencyMs = (int)Stopwatch.GetElapsedTime(startedAt).TotalMilliseconds
            };
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return new ProbeResponse { Reachable = false, Reason = "timeout" };
        }
        catch (HttpRequestException)
        {
            return new ProbeResponse { Reachable = false, Reason = "unreachable" };
        }
    }

    private static readonly string[] FnRemoteSuffixes = [".fnos.net", ".5ddd.com"];

    private static bool IsFnRemoteHost(Uri target) =>
        FnRemoteSuffixes.Any(suffix =>
            target.Host.EndsWith(suffix, StringComparison.OrdinalIgnoreCase));

    /// <summary>网关的无登录响应是 200 + text/plain 的 invalid token，需要读一小段正文才能区分</summary>
    private static async Task<bool> IsGatewayAuthRejectedAsync(
        HttpClient client,
        Uri target,
        HttpResponseMessage head,
        CancellationToken ct)
    {
        if (!head.IsSuccessStatusCode) return false;

        var mediaType = head.Content.Headers.ContentType?.MediaType;
        if (mediaType is not "text/plain") return false;

        var length = head.Content.Headers.ContentLength;
        if (length is null or > 256) return false;

        using var request = new HttpRequestMessage(HttpMethod.Get, target);
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!response.IsSuccessStatusCode) return false;

        var body = await response.Content.ReadAsStringAsync(ct);
        return body.Contains("invalid token", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsLinkLocal(string host)
    {
        if (!IPAddress.TryParse(host, out var address)) return false;

        if (address.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork)
        {
            var bytes = address.GetAddressBytes();
            return bytes[0] == 169 && bytes[1] == 254;
        }

        return address.IsIPv6LinkLocal;
    }
}
