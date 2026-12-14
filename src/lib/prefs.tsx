import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { t, type Key, type Lang } from "@/lib/i18n";
import { dirOf, isLang } from "@/lib/languages";

export const THEMES = [
  "kesar",
  "neel",
  "tulsi",
  "chandan",
  "moti",
  "gulab",
  "aasmaan",
  "haldi",
  "nariyal",
  "geru",
] as const;

export type Theme = (typeof THEMES)[number];

type Prefs = {
  theme: Theme;
  lang: Lang;
  cols: 80 | 136;
  setTheme: (theme: Theme) => void;
  setLang: (lang: Lang) => void;
  setCols: (cols: 80 | 136) => void;
  tx: (key: Key) => string;
};

const Ctx = createContext<Prefs | null>(null);

function isTheme(value: string | null): value is Theme {
  return THEMES.includes(value as Theme);
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("kesar");
  const [lang, setLangState] = useState<Lang>("en");
  const [cols, setCols] = useState<80 | 136>(80);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const storedTheme = localStorage.getItem("shakti-theme");
    const storedLang = localStorage.getItem("shakti-lang-v2");
    const storedCols = localStorage.getItem("shakti-cols");
    if (isTheme(storedTheme)) setTheme(storedTheme);
    if (isLang(storedLang)) setLangState(storedLang);
    if (storedCols === "136" || storedCols === "80") setCols(storedCols === "136" ? 136 : 80);
    setReady(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang;
    document.documentElement.dir = dirOf(lang);
    if (!ready) return;
    localStorage.setItem("shakti-theme", theme);
    localStorage.setItem("shakti-lang-v2", lang);
    localStorage.setItem("shakti-cols", String(cols));
  }, [theme, lang, cols, ready]);

  const setLang = (next: Lang) => {
    if (isLang(next)) setLangState(next);
  };

  return (
    <Ctx.Provider value={{ theme, lang, cols, setTheme, setLang, setCols, tx: (key) => t(lang, key) }}>
      {children}
    </Ctx.Provider>
  );
}

export function usePrefs() {
  const value = useContext(Ctx);
  if (!value) throw new Error("prefs");
  return value;
}
