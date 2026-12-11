export type HostMode = "auto" | "manual";

/** auto 表示跟随当前网址协议 */
export type ProtocolMode = "auto" | "https" | "http";

export type FnTargetType = "fn-app" | "fn-docker";

export type ServiceCardConfig = {
  name: string;
  description?: string;
  hostMode: HostMode;
  protocol?: ProtocolMode;
  /** 自动模式 */
  port?: number | null;
  /** 自动模式 */
  path?: string;
  /** 手动模式 */
  url1?: string;
  /** 手动模式 */
  url2?: string;
  /** 手动模式 */
  url3?: string;
  icon: string;
  openMethod: string;
  /** 飞牛远程访问绑定类型；未绑定时不写 */
  fnType?: FnTargetType;
  /** 子域第一段：应用名，或 {shortId}-{portIndex} */
  fnPrefix?: string;
  /** 统一网关应用的路径前缀；为空表示按子域访问 */
  fnGatewayPrefix?: string;
};
