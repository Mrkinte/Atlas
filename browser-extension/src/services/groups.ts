import type { CardGroup } from "../shared/types";
import { createPublicClient } from "./authSession";

export async function listCardGroups(): Promise<CardGroup[]> {
  const client = await createPublicClient();
  return client.get<CardGroup[]>("/api/card-groups", { auth: false });
}
