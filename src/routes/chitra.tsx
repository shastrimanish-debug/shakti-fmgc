import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { Button, PageTitle, TextArea } from "@/components/ui";
import { inr } from "@/lib/domain";
import { explain } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";
import { useFirmQuery } from "@/lib/queries";
import { askChitra, getDashboard } from "@/lib/shakti-api";

type Chat = { role: "user" | "assistant"; content: string };

export const Route = createFileRoute("/chitra")({
  component: () => (
    <Shell>
      <Chitra />
    </Shell>
  ),
});

function Chitra() {
  const { tx, lang } = usePrefs();
  const dash = useFirmQuery("dash", () => getDashboard());
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Chat[]>([]);

  const send = async (prompt?: string) => {
    const content = (prompt ?? text).trim();
    if (!content || busy) return;
    const history = [...messages, { role: "user" as const, content }];
    setMessages(history);
    setText("");
    setBusy(true);
    try {
      const result = await askChitra({ data: { messages: history } });
      if (!result.ok) {
        setMessages((current) => [...current, { role: "assistant", content: `${tx(result.error === "AI_BUSY" ? "AI_BUSY" : "AI_OFF")} ${tx("noKeyHint")}` }]);
      } else {
        setMessages((current) => [...current, { role: "assistant", content: result.text }]);
      }
    } catch (error) {
      setMessages((current) => [...current, { role: "assistant", content: explain(lang, error) }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageTitle title={tx("chitraTitle")} hint={tx("chitraHello")} />
      <section className="mb-4 grid gap-2 rounded-xl border border-line bg-surface p-4 sm:grid-cols-3">
        <p className="text-sm"><span className="block text-muted">{tx("todayFig")}</span><span className="font-display text-xl tabular-nums">{inr(dash.data?.todayPaise ?? 0)}</span></p>
        <p className="text-sm"><span className="block text-muted">{tx("monthFig")}</span><span className="font-display text-xl tabular-nums">{inr(dash.data?.monthPaise ?? 0)}</span></p>
        <p className="text-sm"><span className="block text-muted">{tx("dueFig")}</span><span className="font-display text-xl tabular-nums">{inr(dash.data?.duePaise ?? 0)}</span></p>
      </section>
      <p className="mb-2 text-sm text-muted">{tx("records")}</p>
      <div className="grid gap-2">
        {messages.map((message, index) => (
          <p key={`${message.role}-${index}`} className={message.role === "user" ? "ml-8 rounded-xl bg-primary px-3 py-3 text-sm text-on-primary" : "mr-8 rounded-xl border border-line bg-surface px-3 py-3 text-sm"}>
            {message.content}
          </p>
        ))}
        {busy ? <p className="text-sm text-muted">{tx("thinking")}</p> : null}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {[tx("suggest1"), tx("suggest2"), tx("suggest3")].map((prompt) => (
          <button key={prompt} type="button" className="press h-11 rounded-sm border border-line bg-surface px-3 text-left text-sm" onClick={() => void send(prompt)}>
            {prompt}
          </button>
        ))}
      </div>
      <form className="mt-4 grid gap-2" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <TextArea value={text} onChange={(event) => setText(event.target.value)} placeholder={tx("chitraPlaceholder")} />
        <Button type="submit" disabled={busy || !text.trim()}>{tx("send")}</Button>
      </form>
    </div>
  );
}
