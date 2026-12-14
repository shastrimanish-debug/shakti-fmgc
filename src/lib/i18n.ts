import en from "@/lib/messages/en.json";

export type Key = keyof typeof en;
export type Lang = string;

const packs = import.meta.glob("./messages/*.json", {
  eager: true,
  import: "default",
}) as Record<string, Partial<Record<Key, string>>>;

function table(lang: string): Partial<Record<Key, string>> | undefined {
  const code = lang.toLowerCase().split("-")[0];
  const hit = Object.entries(packs).find(([path]) => path.endsWith(`/${code}.json`));
  return hit?.[1];
}

export function hasPack(lang: string): boolean {
  const code = lang.toLowerCase().split("-")[0];
  return code === "en" || !!table(code);
}

export function t(lang: Lang, key: Key): string {
  const code = lang.toLowerCase().split("-")[0];
  if (code === "en") return en[key];
  const value = table(code)?.[key];
  return value || en[key];
}

export function explain(lang: Lang, error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error ?? "");
  const cleaned = raw.replace(/^Error:\s*/, "").slice(0, 240);
  const keys = Object.keys(en) as Key[];
  for (const key of keys) {
    if ((cleaned === key || cleaned.includes(key)) && key === key.toUpperCase() && key.includes("_")) return t(lang, key);
  }
  if (cleaned === "required") return t(lang, "required");
  return cleaned || t(lang, "errorTitle");
}
