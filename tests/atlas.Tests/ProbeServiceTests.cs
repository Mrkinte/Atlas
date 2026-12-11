using System.Net;
using System.Text;
using Atlas.Features.Probe;

namespace Atlas.Tests;

public class ProbeServiceTests
{
    [Theory]
    [InlineData("http://192.168.1.18:3000", true)]
    [InlineData("https://example.com/path", true)]
    [InlineData("ftp://example.com", false)]
    [InlineData("file:///etc/passwd", false)]
    [InlineData("http://169.254.169.254/latest/meta-data", false)]
    [InlineData("", false)]
    [InlineData("not a url", false)]
    public void 只接受可探测的Http目标(string url, bool expected)
    {
        Assert.Equal(expected, ProbeService.TryNormalizeTarget(url, out _));
    }

    [Fact]
    public async Task 收到任意Http响应都算可达()
    {
        var service = CreateService(HttpStatusCode.NotFound);

        var result = await service.ProbeAsync(new Uri("http://192.168.1.18:3000"), CancellationToken.None);

        Assert.True(result.Reachable);
        Assert.Null(result.Reason);
    }

    [Fact]
    public async Task 请求失败返回不可达()
    {
        var service = CreateService(new HttpRequestException("refused"));

        var result = await service.ProbeAsync(new Uri("http://192.168.1.18:3000"), CancellationToken.None);

        Assert.False(result.Reachable);
        Assert.Equal("unreachable", result.Reason);
    }

    [Fact]
    public async Task 超时单独标记()
    {
        var service = CreateService(new TaskCanceledException("timeout"));

        var result = await service.ProbeAsync(new Uri("http://192.168.1.18:3000"), CancellationToken.None);

        Assert.False(result.Reachable);
        Assert.Equal("timeout", result.Reason);
    }

    [Theory]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.Forbidden)]
    public async Task 网关拒绝未登录请求标记为需要登录(HttpStatusCode statusCode)
    {
        var service = CreateService(statusCode);

        var result = await service.ProbeAsync(
            new Uri("https://mrkinte.fnos.net/app/u-fanctl"), CancellationToken.None);

        Assert.False(result.Reachable);
        Assert.Equal("auth", result.Reason);
    }

    [Fact]
    public async Task 普通服务返回未授权仍算可达()
    {
        var service = CreateService(HttpStatusCode.Unauthorized);

        var result = await service.ProbeAsync(
            new Uri("http://192.168.1.18:3000"), CancellationToken.None);

        Assert.True(result.Reachable);
        Assert.Null(result.Reason);
    }

    [Fact]
    public async Task 网关无令牌页面标记为需要登录()
    {
        var service = CreateService(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent("invalid token", Encoding.UTF8, "text/plain"),
        });

        var result = await service.ProbeAsync(
            new Uri("https://mrkinte.fnos.net/app/u-fanctl"), CancellationToken.None);

        Assert.False(result.Reachable);
        Assert.Equal("auth", result.Reason);
    }

    private static ProbeService CreateService(HttpStatusCode statusCode) =>
        new(
            new StubHttpClientFactory(
                new StubHandler((_, _) => Task.FromResult(new HttpResponseMessage(statusCode)))));

    private static ProbeService CreateService(Func<HttpRequestMessage, HttpResponseMessage> respond) =>
        new(
            new StubHttpClientFactory(
                new StubHandler((request, _) => Task.FromResult(respond(request)))));

    private static ProbeService CreateService(Exception error) =>
        new(
            new StubHttpClientFactory(
                new StubHandler((_, _) => Task.FromException<HttpResponseMessage>(error))));

    private sealed class StubHttpClientFactory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler, false);
    }

    private sealed class StubHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> send)
        : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken) =>
            send(request, cancellationToken);
    }
}
