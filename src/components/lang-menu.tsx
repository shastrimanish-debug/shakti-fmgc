import { useMemo, useState } from "react";
import { Field, SelectInput, TextInput } from "@/components/ui";
import { hasPack } from "@/lib/i18n";
import { LANGS } from "@/lib/languages";
import { usePrefs } from "@/lib/prefs";

export function LangMenu() {
  const { lang, setLang, tx } = usePrefs();
  const [query, setQuery] = useState("");
  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = LANGS.filter((item) => {
      if (item.code === lang) return true;
      if (!q) return true;
      return item.native.toLowerCase().includes(q) || item.name.toLowerCase().includes(q) || item.code.includes(q);
    });
    return [...list].sort((a, b) => {
      const pack = Number(hasPack(b.code)) - Number(hasPack(a.code));
      if (pack) return pack;
      return a.name.localeCompare(b.name);
    });
  }, [query, lang]);
  return (
    <div className="grid gap-2">
      <Field label={tx("pickLanguage")}>
        <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tx("searchLang")} />
      </Field>
      <SelectInput value={lang} onChange={(event) => setLang(event.target.value)}>
        {options.map((item) => (
          <option key={item.code} value={item.code}>
            {item.native} · {item.name}
          </option>
        ))}
      </SelectInput>
    </div>
  );
}
