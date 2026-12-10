namespace Atlas;

/// <summary>
///     部署形态。飞牛网关由网关完成登录校验，Atlas 自身不开放密码登录与证书管理；
///     独立部署保留完整的账号密码登录与 HTTPS 配置能力
/// </summary>
public sealed record DeploymentMode(bool IsGateway)
{
    public static DeploymentMode Standalone { get; } = new(false);

    public static DeploymentMode Gateway { get; } = new(true);
}
