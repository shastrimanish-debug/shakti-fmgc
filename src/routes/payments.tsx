import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { can, Shell, useFirm } from "@/components/shell";
import { Button, EmptyState, Field, PageTitle, SelectInput, TextInput } from "@/components/ui";
import { businessToday, formatInDate, inr, rupeesToPaise } from "@/lib/domain";
import { explain } from "@/lib/i18n";
import { runOrQueue } from "@/lib/offline";
import { usePrefs } from "@/lib/prefs";
import { useFirmQuery } from "@/lib/queries";
import { listInvoices, listParties, listPayments, recordPayment } from "@/lib/shakti-api";

export const Route = createFileRoute("/payments")({
  component: () => (
    <Shell>
      <Payments />
    </Shell>
  ),
});

function Payments() {
  const { tx, lang } = usePrefs();
  const { role } = useFirm();
  const queryClient = useQueryClient();
  const payments = useFirmQuery("payments", () => listPayments());
  const parties = useFirmQuery("parties", () => listParties());
  const invoices = useFirmQuery("invoices-all", () => listInvoices({ data: { kind: "all" } }));
  const [partyId, setPartyId] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("cash");
  const [ref, setRef] = useState("");
  const [paidOn, setPaidOn] = useState(businessToday());
  const [busy, setBusy] = useState(false);
  const openBills = (invoices.data ?? []).filter((bill) => bill.status === "posted" && bill.paidPaise < bill.totalPaise && (!partyId || true));
  const editor = can(role, ["billing"]);
  const save = async () => {
    setBusy(true);
    const payload = {
      clientId: crypto.randomUUID(),
      partyId,
      invoiceId,
      amountPaise: rupeesToPaise(amount),
      mode,
      ref,
      note: "",
      paidOn,
    };
    try {
      const outcome = await runOrQueue("payment", payload, () => recordPayment({ data: payload }));
      toast.success(outcome.queued ? tx("queuedBill") : tx("paymentSaved"));
      setAmount("");
      setRef("");
      setInvoiceId("");
      await queryClient.invalidateQueries({ queryKey: ["pulse"] });
    } catch (error) {
      toast.error(explain(lang, error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageTitle title={tx("payments")} hint={tx("payAgainst")} />
      {editor ? (
        <form className="panel mb-4 grid gap-3 rounded-xl border border-line bg-surface p-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx("party")}>
              <SelectInput value={partyId} onChange={(event) => setPartyId(event.target.value)}>
                <option value="">{tx("select")}</option>
                {(parties.data ?? []).map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
              </SelectInput>
            </Field>
            <Field label={tx("against")}>
              <SelectInput value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)}>
                <option value="">{tx("noInvoice")}</option>
                {openBills.map((bill) => (
                  <option key={bill.id} value={bill.id}>{bill.number} · {bill.partyName} · {inr(bill.totalPaise - bill.paidPaise)}</option>
                ))}
              </SelectInput>
            </Field>
            <Field label={tx("amount")}><TextInput required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
            <Field label={tx("mode")}>
              <SelectInput value={mode} onChange={(event) => setMode(event.target.value)}>
                <option value="cash">{tx("cash")}</option>
                <option value="upi">{tx("upi")}</option>
                <option value="neft">{tx("neft")}</option>
                <option value="cheque">{tx("cheque")}</option>
              </SelectInput>
            </Field>
            <Field label={tx("ref")}><TextInput value={ref} onChange={(event) => setRef(event.target.value)} placeholder={tx("refPh")} /></Field>
            <Field label={tx("payDate")}><TextInput type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} /></Field>
          </div>
          <Button type="submit" disabled={busy}>{tx("savePayment")}</Button>
        </form>
      ) : null}
      {(payments.data ?? []).length === 0 ? <EmptyState title={tx("emptyPay")} body={tx("newPayment")} /> : null}
      <div className="grid gap-2">
        {(payments.data ?? []).map((pay) => (
          <article key={pay.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-3">
            <div>
              <p className="font-medium">{pay.partyName || tx("cash")}</p>
              <p className="text-sm text-muted">{formatInDate(pay.paidOn)} · {pay.mode}{pay.invoiceNumber ? ` · ${pay.invoiceNumber}` : ""}</p>
            </div>
            <p className="tabular-nums">{inr(pay.amountPaise)}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
