import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, EmptyState, Field, PageTitle, SelectInput, TextInput } from "@/components/ui";
import { can, useFirm } from "@/components/shell";
import {
  businessToday,
  exclusiveRate,
  formatInDate,
  inr,
  isIntra,
  qtyToMilli,
  rupeesToPaise,
  stateName,
  summarize,
} from "@/lib/domain";
import { explain } from "@/lib/i18n";
import { runOrQueue } from "@/lib/offline";
import { usePrefs } from "@/lib/prefs";
import { useFirmQuery } from "@/lib/queries";
import { cancelInvoice, listInvoices, listParties, listProducts, postInvoice } from "@/lib/shakti-api";

type Draft = {
  key: string;
  productId: string | null;
  name: string;
  hsn: string;
  unit: string;
  qty: string;
  rate: string;
  disc: string;
  gst: number;
};

export function BillingScreen({ kind }: { kind: "sale" | "purchase" }) {
  const { tx, lang } = usePrefs();
  const { company, role } = useFirm();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const allowed = kind === "purchase" ? can(role, ["warehouse", "billing"]) : can(role, ["billing", "sales"]);
  const products = useFirmQuery("products", () => listProducts());
  const parties = useFirmQuery("parties", () => listParties());
  const book = useFirmQuery(`invoices-${kind}`, () => listInvoices({ data: { kind } }));
  const [tab, setTab] = useState<"new" | "book">(allowed ? "new" : "book");
  const [query, setQuery] = useState("");
  const [partyId, setPartyId] = useState("");
  const [date, setDate] = useState(businessToday());
  const [notes, setNotes] = useState("");
  const [inclusive, setInclusive] = useState(false);
  const [lines, setLines] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const party = parties.data?.find((item) => item.id === partyId);
  const partyState = party?.stateCode || company.stateCode;
  const intra = isIntra(company.stateCode, partyState);
  const inputs = lines.map((line) => ({
    productId: line.productId,
    name: line.name,
    hsn: line.hsn,
    unit: line.unit,
    qtyMilli: Math.max(0, qtyToMilli(line.qty)),
    ratePaise: inclusive ? exclusiveRate(rupeesToPaise(line.rate), line.gst) : rupeesToPaise(line.rate),
    discountBps: Math.round(Math.min(100, Math.max(0, Number(line.disc) || 0)) * 100),
    gstRate: line.gst,
  }));
  const totals = summarize(inputs, intra);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products.data ?? [])
      .filter((item) => item.active && (!q || `${item.name} ${item.sku}`.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [products.data, query]);

  const addProduct = (product: NonNullable<typeof products.data>[number]) => {
    const base = kind === "purchase" ? product.purchasePaise : product.ratePaise;
    const shown = inclusive ? Math.round((base * (100 + product.gstRate)) / 100) : base;
    setLines((current) => [
      ...current,
      {
        key: crypto.randomUUID(),
        productId: product.id,
        name: product.name,
        hsn: product.hsn,
        unit: product.unit,
        qty: "1",
        rate: (shown / 100).toFixed(2),
        disc: "0",
        gst: product.gstRate,
      },
    ]);
    setQuery("");
  };

  const save = async (receive: "none" | "cash" | "print") => {
    if (!lines.length) {
      toast.error(tx("NO_LINES"));
      return;
    }
    setBusy(true);
    const payload = {
      clientId: crypto.randomUUID(),
      kind,
      partyId: partyId || "",
      partyName: party?.name || (kind === "sale" ? "Cash" : "Supplier"),
      invoiceDate: date,
      notes,
      payMode: "cash",
      receivePaise: receive === "none" ? 0 : totals.total,
      lines: inputs.filter((line) => line.qtyMilli > 0),
    };
    try {
      const outcome = await runOrQueue("invoice", payload, () => postInvoice({ data: payload }));
      if (outcome.queued) toast.success(tx("queuedBill"));
      else {
        toast.success(`${tx("savedOk")} ${outcome.result.number}`);
        if (receive === "print") {
          await navigate({ to: "/print/$id", params: { id: outcome.result.id } });
        }
      }
      setLines([]);
      setNotes("");
      await queryClient.invalidateQueries({ queryKey: ["pulse"] });
    } catch (error) {
      toast.error(explain(lang, error));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    if (!window.confirm(tx("confirmCancel"))) return;
    try {
      await cancelInvoice({ data: { id } });
      toast.success(tx("cancelledOk"));
      await queryClient.invalidateQueries({ queryKey: ["pulse"] });
    } catch (error) {
      toast.error(explain(lang, error));
    }
  };

  return (
    <div>
      <PageTitle
        title={kind === "sale" ? tx("bill") : tx("purchase")}
        hint={intra ? tx("intraLabel") : tx("interLabel")}
        action={
          <div className="grid grid-cols-2 gap-2">
            <Button variant={tab === "new" ? "primary" : "line"} onClick={() => setTab("new")}>
              {kind === "sale" ? tx("newBill") : tx("newPurchase")}
            </Button>
            <Button variant={tab === "book" ? "primary" : "line"} onClick={() => setTab("book")}>
              {kind === "sale" ? tx("saleBook") : tx("purchaseBook")}
            </Button>
          </div>
        }
      />
      {tab === "book" || !allowed ? (
        <div className="grid gap-2">
          {(book.data ?? []).length === 0 ? <EmptyState title={tx("noBills")} body={tx("dashHint")} /> : null}
          {(book.data ?? []).map((bill) => (
            <article key={bill.id} className="grid gap-2 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <p className="font-medium">{bill.partyName}</p>
                <p className="text-sm text-muted tabular-nums">
                  {bill.number} · {formatInDate(bill.invoiceDate)} · {bill.status === "cancelled" ? tx("cancelled") : bill.paidPaise >= bill.totalPaise ? tx("paid") : tx("credit")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-xl tabular-nums">{inr(bill.totalPaise)}</p>
                <Link to="/print/$id" params={{ id: bill.id }} className="press inline-flex h-11 items-center rounded-sm border border-line px-3 text-sm">
                  {tx("print")}
                </Link>
                {bill.status === "posted" && can(role, ["billing"]) ? (
                  <Button variant="ghost" onClick={() => void cancel(bill.id)}>{tx("cancel")}</Button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tx("party")}>
                <SelectInput value={partyId} onChange={(event) => setPartyId(event.target.value)}>
                  <option value="">{kind === "sale" ? tx("walkIn") : tx("select")}</option>
                  {(parties.data ?? [])
                    .filter((item) => (kind === "purchase" ? item.kind === "supplier" : item.kind === "customer"))
                    .map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                </SelectInput>
              </Field>
              <Field label={tx("date")}>
                <TextInput type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              </Field>
            </div>
            <p className="text-sm text-muted">
              {party ? `${party.name} · ${party.gstin || tx("unreg")} · ${stateName(partyState)}` : tx("cashSale")}
            </p>
            <Field label={tx("searchItem")}>
              <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tx("searchItem")} />
            </Field>
            {query ? (
              <div className="overflow-hidden rounded-xl border border-line bg-surface">
                {matches.map((product) => (
                  <button key={product.id} type="button" onClick={() => addProduct(product)} className="flex h-11 w-full items-center justify-between gap-3 border-b border-line px-3 text-left text-sm last:border-0">
                    <span className="truncate">{product.name}</span>
                    <span className="shrink-0 tabular-nums text-muted">{inr(kind === "purchase" ? product.purchasePaise : product.ratePaise)}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={inclusive}
                onChange={() => {
                  setInclusive((prev) => {
                    const next = !prev;
                    setLines((current) =>
                      current.map((line) => {
                        const paise = rupeesToPaise(line.rate);
                        const converted = next ? Math.round((paise * (100 + line.gst)) / 100) : exclusiveRate(paise, line.gst);
                        return { ...line, rate: (converted / 100).toFixed(2) };
                      }),
                    );
                    return next;
                  });
                }}
              />
              {tx("inclusive")}
            </label>
            {lines.length === 0 ? <EmptyState title={tx("addItem")} body={tx("emptyLines")} /> : null}
            <div className="grid gap-2">
              {lines.map((line, index) => (
                <article key={line.key} className="rounded-xl border border-line bg-surface p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{line.name}</p>
                    <button type="button" className="text-sm text-danger" onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}>
                      {tx("removeLine")}
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Field label={tx("qty")}>
                      <TextInput inputMode="decimal" value={line.qty} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, qty: event.target.value } : item))} />
                    </Field>
                    <Field label={inclusive ? tx("rateInc") : tx("rateEx")}>
                      <TextInput inputMode="decimal" value={line.rate} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, rate: event.target.value } : item))} />
                    </Field>
                    <Field label={tx("disc")}>
                      <TextInput inputMode="decimal" value={line.disc} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, disc: event.target.value } : item))} />
                    </Field>
                    <Field label={tx("gst")}>
                      <SelectInput value={line.gst} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, gst: Number(event.target.value) } : item))}>
                        {[0, 5, 12, 18, 28].map((rate) => <option key={rate} value={rate}>{rate}</option>)}
                      </SelectInput>
                    </Field>
                  </div>
                  <p className="mt-2 text-sm tabular-nums text-muted">{tx("lineAmt")} {inr(totals.lines[index]?.total ?? 0)}</p>
                </article>
              ))}
            </div>
            <Field label={tx("notes")}>
              <TextInput value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={tx("notesPh")} />
            </Field>
          </section>
          <aside className="panel h-fit rounded-xl border border-line bg-surface p-4 lg:sticky lg:top-4">
            <p className="text-sm text-muted">{tx("totalItems")} {lines.length}</p>
            <dl className="mt-3 grid gap-2 text-sm tabular-nums">
              <Row label={tx("gross")} value={inr(totals.gross)} />
              <Row label={tx("discount")} value={inr(totals.discount)} />
              <Row label={tx("taxable")} value={inr(totals.taxable)} />
              {intra ? (
                <>
                  <Row label={tx("cgst")} value={inr(totals.cgst)} />
                  <Row label={tx("sgst")} value={inr(totals.sgst)} />
                </>
              ) : (
                <Row label={tx("igst")} value={inr(totals.igst)} />
              )}
              <Row label={tx("roundOff")} value={inr(totals.round)} />
            </dl>
            <p className="mt-3 font-display text-3xl tabular-nums">{inr(totals.total)}</p>
            <div className="mt-4 grid gap-2">
              <Button disabled={busy || !lines.length} onClick={() => void save("none")}>{tx("saveBill")}</Button>
              {kind === "sale" ? <Button variant="line" disabled={busy || !lines.length} onClick={() => void save("cash")}>{tx("saveCash")}</Button> : null}
              <Button variant="line" disabled={busy || !lines.length} onClick={() => void save("print")}>{tx("savePrint")}</Button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
