import type { Card, CreateCardRequest } from "../shared/types";
import { createSessionClient } from "./authSession";

export async function listCards(): Promise<Card[]> {
  const client = await createSessionClient();
  return client.get<Card[]>("/api/cards");
}

export async function createCard(card: CreateCardRequest): Promise<Card> {
  const client = await createSessionClient();
  return client.post<Card>("/api/cards", card);
}
