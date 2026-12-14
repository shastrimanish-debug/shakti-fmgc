import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { RequireFirm, useFirm } from "@/components/shell";
import { Button } from "@/components/ui";
import { amountInWords, formatInDate, inr, inrPlain, qtyLabel, stateName } from "@/lib/domain";
import { downloadPrn, layoutInvoice, sendToDotMatrix, serialAvailable, toEscP } from "@/lib/escp";
import { explain } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";
import type { PrintDoc } from "@/lib/print-doc";
import { getInvoice } from "@/lib/shakti-api";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/print/$id")({
  component: PrintRoute,
});

function PrintRoute() {
  const { id } = Route.useParams();
  return (
    <RequireFirm chrome={false}>
      <Paper id={id} />
    </RequireFirm>
  );
}

function Paper({ id }: { id: string }) {
  const { tx, lang, cols } = usePrefs();
  const { company } = useFirm();
  const [mode, setMode] = useState<"a4" | "dot">("a4");
  const invoice = useQuery({ queryKey: ["invoice", id], queryFn: () => getInvoice({ data: { id } }) });
  const doc = useMemo(() => (invoice.data ? toDoc(invoice.data, company) : null), [invoice.data, company]);
  const text = doc ? layoutInvoice(doc, cols) : "";
  const send = async () => {
    if (!doc) return;
    try {
      if (!serialAvailable()) {
        toast.error(tx("serialMissing"));
        return;
      }
      await sendToDotMatrix(toEscP(text, cols));
      toast.success(tx("serialDone"));
    } catch (error) {
      const raw = explain(lang, error);
      toast.error(raw.includes("SERIAL") ? tx("serialMissing") : raw);
    }
  };
  if (!doc) {
    return <main className="grid min-h-screen place-items-center text-sm text-muted">{invoice.isError ? explain(lang, invoice.error) : tx("loading")}</main>;
  }
  return (
    <main className="min-h-screen bg-bg px-3 py-4 text-ink">
      <div className="no-print mx-auto mb-4 flex max-w-3xl flex-wrap items-center gap-2">
        <Link to="/billing" className="press inline-flex h-11 items-center rounded-sm border border-line bg-surface px-3 text-sm">{tx("back")}</Link>
        <Button variant={mode === "a4" ? "primary" : "line"} onClick={() => setMode("a4")}>{tx("a4")}</Button>
        <Button variant={mode === "dot" ? "primary" : "line"} onClick={() => setMode("dot")}>{tx("dot")}</Button>
        <Button variant="line" onClick={() => window.print()}>{tx("browserPrint")}</Button>
        <Button variant="line" onClick={() => downloadPrn(`${doc.number.replace(/\//g, "-")}.prn`, toEscP(text, cols))}>{tx("downloadPrn")}</Button>
        <Button variant="line" onClick={() => void send()}>{tx("sendPrinter")}</Button>
        <Button variant="ghost" onClick={() => void navigator.clipboard.writeText(text).then(() => toast.success(tx("copied")))}>{tx("copyText")}</Button>
      </div>
      {mode === "dot" ? (
        <pre className="dot-preview paper mx-auto max-w-3xl overflow-x-auto rounded-xl border border-line p-4">{text}</pre>
      ) : (
        <article className="paper mx-auto max-w-3xl rounded-xl border border-line p-5 sm:p-8">
          <header className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs tracking-[0.16em]">SHAKTI FMCG</p>
              <h1 className="font-display text-3xl">{doc.legal}</h1>
              <p className="text-sm">{doc.address}</p>
              <p className="text-sm">GSTIN {doc.gstin || "—"} · {doc.stateName} ({doc.stateCode})</p>
              <p className="text-sm">{doc.phone}</p>
            </div>
            <div className="text-right text-sm">
              <p className="font-medium">{doc.kind === "purchase" ? tx("purchaseInvoice") : tx("taxInvoice")}</p>
              <p className="tabular-nums">{doc.number}</p>
              <p>{doc.date}</p>
              <p>{doc.intra ? tx("intraLabel") : tx("interLabel")}</p>
            </div>
          </header>
          <section className="mt-4 border-t border-black/15 pt-3 text-sm">
            <p className="text-xs tracking-wide">{tx("billTo")}</p>
            <p className="font-medium">{doc.partyName}</p>
            <p>GSTIN {doc.partyGstin || tx("unreg")} · {doc.partyState}</p>
          </section>
          <table className="mt-4 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/20">
                <th className="py-2 font-medium">{tx("item")}</th>
                <th className="py-2 font-medium">{tx("hsn")}</th>
                <th className="py-2 text-right font-medium">{tx("qty")}</th>
                <th className="py-2 text-right font-medium">{tx("amt")}</th>
              </tr>
            </thead>
            <tbody>
              {invoice.data?.lines.map((line) => (
                <tr key={line.id} className="border-b border-black/10">
                  <td className="py-2">{line.name}<span className="block text-xs">GST {line.gstRate}%</span></td>
                  <td className="py-2">{line.hsn || "—"}</td>
                  <td className="py-2 text-right tabular-nums">{qtyLabel(line.qtyMilli)} {line.unit}</td>
                  <td className="py-2 text-right tabular-nums">{inr(line.taxablePaise + line.cgstPaise + line.sgstPaise + line.igstPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="mt-4 ml-auto grid max-w-xs gap-1 text-sm tabular-nums">
            <Sum label={tx("taxable")} value={doc.taxable} />
            {doc.intra ? <><Sum label={tx("cgst")} value={doc.cgst} /><Sum label={tx("sgst")} value={doc.sgst} /></> : <Sum label={tx("igst")} value={doc.igst} />}
            <Sum label={tx("roundOff")} value={doc.round} />
            <div className="mt-1 flex justify-between border-t border-black/20 pt-2 font-medium">
              <dt>{tx("grand")}</dt>
              <dd>{doc.total}</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm">{doc.words}</p>
          {doc.notes ? <p className="mt-2 text-sm">{doc.notes}</p> : null}
          <footer className="mt-8 flex items-end justify-between gap-4 text-sm">
            <p className="max-w-xs text-xs">{tx("declaration")}<br />{tx("poweredFoot")}</p>
            <p className="text-right">{tx("forFirm")} {doc.legal}<br /><span className="mt-8 block">{tx("signatory")}</span></p>
          </footer>
        </article>
      )}
    </main>
  );
}

function Sum({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function toDoc(
  invoice: NonNullable<Awaited<ReturnType<typeof getInvoice>>>,
  company: { name: string; legalName: string; gstin: string; address: string; phone: string; stateName: string; stateCode: string; currency: string },
): PrintDoc {
  return {
    firm: company.name,
    legal: company.legalName,
    gstin: company.gstin,
    address: company.address,
    phone: company.phone,
    stateName: company.stateName,
    stateCode: company.stateCode,
    number: invoice.number,
    date: formatInDate(invoice.invoiceDate),
    kind: invoice.kind,
    partyName: invoice.partyName,
    partyGstin: invoice.partyGstin,
    partyState: invoice.partyState ? `${stateName(invoice.partyState)} (${invoice.partyState})` : "",
    intra: invoice.intra,
    lines: invoice.lines.map((line) => ({
      name: line.name,
      hsn: line.hsn,
      qty: `${qtyLabel(line.qtyMilli)} ${line.unit}`,
      unit: line.unit,
      rate: inrPlain(line.ratePaise),
      disc: (line.discountBps / 100).toFixed(1),
      gst: line.gstRate,
      taxable: inrPlain(line.taxablePaise),
      amount: inrPlain(line.taxablePaise + line.cgstPaise + line.sgstPaise + line.igstPaise),
    })),
    taxable: `${company.currency} ${inrPlain(invoice.subtotalPaise - invoice.discountPaise)}`,
    cgst: `${company.currency} ${inrPlain(invoice.cgstPaise)}`,
    sgst: `${company.currency} ${inrPlain(invoice.sgstPaise)}`,
    igst: `${company.currency} ${inrPlain(invoice.igstPaise)}`,
    round: `${company.currency} ${inrPlain(invoice.roundPaise)}`,
    total: `${company.currency} ${inrPlain(invoice.totalPaise)}`,
    words: amountInWords(invoice.totalPaise, company.currency),
    notes: invoice.notes,
  };
}
