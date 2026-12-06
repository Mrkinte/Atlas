import { client } from "@/apis/client.ts";
import type { components } from "@/apis/schema";

export type CardExtensionInfo = components["schemas"]["ExtensionInfo"];

export function listCardExtensions() {
  return client.GET("/api/extensions/cards");
}

export function installCardExtension(file: File) {
  const body = new FormData();
  body.append("file", file);
  return client.POST("/api/extensions/cards", {
    // openapi-fetch 原样透传 FormData，生成类型把 binary 描述为 string，需要收窄
    body: body as never,
  });
}

export function uninstallCardExtension(name: string) {
  return client.DELETE("/api/extensions/cards/{name}", {
    params: { path: { name } },
  });
}
