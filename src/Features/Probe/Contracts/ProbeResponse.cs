namespace Atlas.Features.Probe.Contracts;

public class ProbeResponse
{
    public bool Reachable { get; set; }

    public int? LatencyMs { get; set; }

    /// <summary>unreachable、timeout 或 auth（网关要求登录），可达时为空</summary>
    public string? Reason { get; set; }
}
