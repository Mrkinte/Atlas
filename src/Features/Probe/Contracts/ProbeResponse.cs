namespace Atlas.Features.Probe.Contracts;

public class ProbeResponse
{
    public bool Reachable { get; set; }

    public int? LatencyMs { get; set; }

    /// <summary>unreachable 或 timeout，可达时为空</summary>
    public string? Reason { get; set; }
}
