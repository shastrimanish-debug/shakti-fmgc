import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { Button, EmptyState, Field, PageTitle, Stat, TextInput } from "@/components/ui";
import { businessToday, formatInDate, inr, monthStart } from "@/lib/domain";
import { usePrefs } from "@/lib/prefs";
import { useFirmQuery } from "@/lib/queries";
import { getReport } from "@/lib/shakti-api";

export const Route = createFileRoute("/reports")({
  component: () => (
    <Shell>
      <Reports />
    </Shell>
  ),
});

function Reports() {
  const { tx } = usePrefs();
  const today = businessToday();
  const [from, setFrom] = useState(monthStart(today));
  const [to, setTo] = useState(today);
  const [range, setRange] = useState({ from, to });
  const report = useFirmQuery(`report-${range.from}-${range.to}`, () => getReport({ data: range }));
  return (
    <div>
      <PageTitle title={tx("reports")} hint={tx("reportLead")} />
      <form className="mb-4 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); setRange({ from, to }); }}>
        <Field label={tx("from")}><TextInput type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
        <Field label={tx("to")}><TextInput type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
        <Button type="submit">{tx("apply")}</Button>
      </form>
      <div className="grid gap-3 sm:grid-cols-2">
        <Stat label={tx("sales")} value={inr(report.data?.salePaise ?? 0)} />
        <Stat label={tx("purchases")} value={inr(report.data?.purchasePaise ?? 0)} />
      </div>
      <h2 className="mt-6 font-display text-xl">{tx("gstSummary")}</h2>
      {(report.data?.byRate ?? []).length === 0 ? <EmptyState title={tx("noRows")} body={tx("reportLead")} /> : (
        <div className="mt-2 overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">{tx("gst")}</th>
                <th className="px-3 py-2 font-medium">{tx("taxableValue")}</th>
                <th className="px-3 py-2 font-medium">{tx("cgst")}</th>
                <th className="px-3 py-2 font-medium">{tx("sgst")}</th>
                <th className="px-3 py-2 font-medium">{tx("igst")}</th>
              </tr>
            </thead>
            <tbody>
              {(report.data?.byRate ?? []).map((row) => (
                <tr key={row.gstRate} className="border-t border-line bg-surface tabular-nums">
                  <td className="px-3 py-2">{row.gstRate}%</td>
                  <td className="px-3 py-2">{inr(row.taxable)}</td>
                  <td className="px-3 py-2">{inr(row.cgst)}</td>
                  <td className="px-3 py-2">{inr(row.sgst)}</td>
                  <td className="px-3 py-2">{inr(row.igst)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h2 className="mt-6 font-display text-xl">{tx("hsnSummary")}</h2>
      <div className="mt-2 grid gap-2">
        {(report.data?.byHsn ?? []).map((row) => (
          <div key={row.hsn} className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-3 text-sm">
            <span>{row.hsn}</span>
            <span className="tabular-nums">{inr(row.taxable)} · {inr(row.tax)}</span>
          </div>
        ))}
      </div>
      <h2 className="mt-6 font-display text-xl">{tx("saleBook")}</h2>
      <div className="mt-2 grid gap-2">
        {(report.data?.invoices ?? []).map((bill) => (
          <div key={bill.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-3 text-sm">
            <span>{formatInDate(bill.invoiceDate)} · {bill.number} · {bill.partyName}</span>
            <span className="tabular-nums">{inr(bill.totalPaise)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
