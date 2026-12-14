import { messageOf } from "@/lib/domain";

export type OutboxKind = "invoice" | "payment" | "product" | "party" | "stock";

export type OutboxItem = {
  id: string;
  kind: OutboxKind;
  payload: unknown;
  error?: string;
  createdAt: string;
};

const KEY = "shakti-outbox-v1";

export function readOutbox(): OutboxItem[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "[]") as OutboxItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOutbox(items: OutboxItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

export function enqueue(kind: OutboxKind, payload: unknown) {
  const items = readOutbox();
  items.push({
    id: crypto.randomUUID(),
    kind,
    payload,
    createdAt: new Date().toISOString(),
  });
  writeOutbox(items);
}

export function isNetwork(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const raw = messageOf(error).toLowerCase();
  return (
    raw.includes("failed to fetch") ||
    raw.includes("networkerror") ||
    raw.includes("load failed") ||
    raw.includes("network request failed")
  );
}

export function cacheSet(key: string, data: unknown) {
  try {
    localStorage.setItem(`shakti-cache:${key}`, JSON.stringify({ at: Date.now(), data }));
  } catch {
    /* full storage — keep working online */
  }
}

export function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`shakti-cache:${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: T };
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

export async function runOrQueue<T>(
  kind: OutboxKind,
  payload: unknown,
  run: () => Promise<T>,
): Promise<{ queued: true } | { queued: false; result: T }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    enqueue(kind, payload);
    return { queued: true };
  }
  try {
    const result = await run();
    return { queued: false, result };
  } catch (error) {
    const raw = messageOf(error);
    if (raw.includes("Unauthorized") || raw.includes("401")) throw error;
    if (isNetwork(error)) {
      enqueue(kind, payload);
      return { queued: true };
    }
    throw error;
  }
}
