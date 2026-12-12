import type { SelectOption } from "naive-ui";
import type { components } from "@/apis/schema";
import type { FnTargetType } from "@/cards/ServiceCard/config.ts";

export type FnosTargetsResponse = components["schemas"]["FnosTargetsResponse"];

export type FnTargetBinding = {
  fnType: FnTargetType;
  fnPrefix: string;
  fnGatewayPrefix?: string;
};

export type FnTargetOptions = {
  options: SelectOption[];
  index: Map<string, FnTargetBinding>;
};

/** 把探测结果转成 NaiveUI 下拉选项，同时保留选项到完整绑定的映射 */
export function buildFnTargetOptions(
  targets: FnosTargetsResponse | null,
  current?: Partial<FnTargetBinding>,
): FnTargetOptions {
  const options: SelectOption[] = [{ label: "不使用", value: "" }];
  const index = new Map<string, FnTargetBinding>();

  if (targets) {
    const appOptions: SelectOption[] = targets.apps.map((app) => {
      const value = `fn-app:${app.appName}`;
      index.set(value, {
        fnType: "fn-app",
        fnPrefix: app.appName,
        fnGatewayPrefix: app.unifiedGateway ? (app.gatewayPrefix ?? undefined) : undefined,
      });
      return {
        label: `${app.appName}（${app.unifiedGateway ? "网关" : "子域"}）`,
        value,
      };
    });

    if (appOptions.length > 0) {
      options.push({
        type: "group",
        key: "apps",
        label: "应用",
        children: appOptions,
      });
    }

    if (targets.dockerAvailable) {
      const dockerOptions: SelectOption[] = [];
      for (const container of targets.containers) {
        for (const port of container.ports) {
          const prefix = `${container.shortId}-${port.index}`;
          const value = `fn-docker:${prefix}`;
          index.set(value, { fnType: "fn-docker", fnPrefix: prefix });
          dockerOptions.push({
            label: `${container.name}:${port.publicPort}`,
            value,
          });
        }
      }

      if (dockerOptions.length > 0) {
        options.push({
          type: "group",
          key: "docker",
          label: "Docker",
          children: dockerOptions,
        });
      }
    }
  }

  if (current?.fnType && current.fnPrefix) {
    const value = `${current.fnType}:${current.fnPrefix}`;
    if (!index.has(value)) {
      index.set(value, {
        fnType: current.fnType,
        fnPrefix: current.fnPrefix,
        fnGatewayPrefix: current.fnGatewayPrefix,
      });
      options.unshift({ label: `已失效：${current.fnPrefix}`, value });
    }
  }

  return { options, index };
}
