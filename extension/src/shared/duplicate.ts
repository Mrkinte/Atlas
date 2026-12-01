import type { Card, ServiceCardData } from "./types";
import { normalizeUrl } from "./url";

const SERVICE_URL_FIELDS = ["url1", "url2", "url3"] as const;

function serviceData(card: Card): Partial<ServiceCardData> | null {
  if (card.type !== "ServiceCard" || !card.data) return null;
  return card.data as Partial<ServiceCardData>;
}

export function collectServiceCardUrls(cards: Card[]): Set<string> {
  const urls = new Set<string>();

  for (const card of cards) {
    const data = serviceData(card);
    if (!data) continue;

    for (const field of SERVICE_URL_FIELDS) {
      const normalized = normalizeUrl(data[field]);
      if (normalized) urls.add(normalized);
    }
  }

  return urls;
}

export function isDuplicateUrl(cards: Card[], url: string): boolean {
  const normalized = normalizeUrl(url);
  if (!normalized) return false;
  return collectServiceCardUrls(cards).has(normalized);
}
