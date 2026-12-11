import { client } from "@/apis/client.ts";

export function getFnosTargets() {
  return client.GET("/api/fnos/targets");
}
