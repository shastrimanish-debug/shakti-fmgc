import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { can, Shell, useFirm } from "@/components/shell";
import { Button, EmptyState, Field, Modal, PageTitle, SelectInput, TextInput } from "@/components/ui";
import { DEFAULT_CATEGORIES } from "@/lib/catalog";
import { GST_RATES, inr, qtyLabel, qtyToMilli, rupeesToPaise } from "@/lib/domain";
import { explain } from "@/lib/i18n";
import { runOrQueue } from "@/lib/offline";
import { usePrefs } from "@/lib/prefs";
import { useFirmQuery } from "@/lib/queries";
import { adjustStock, listProducts, saveProduct, setProductActive } from "@/lib/shakti-api";

export const Route = createFileRoute("/inventory")({
  component: () => (
    <Shell>
      <Inventory />
    </Shell>
  ),
});

type Row = Awaited<ReturnType<typeof listProducts>>[number];

const blank = {
  id: "",
  sku: "",
  name: "",
  category: "Biscuits",
  hsn: "",
  unit: "PCS",
  mrp: "",
  rate: "",
  cost: "",
  gst: "18",
  stock: "",
  reorder: "",
  rack: "",
};

function Inventory() {
  const { tx, lang } = usePrefs();
  const { role } = useFirm();
  const queryClient = useQueryClient();
  const products = useFirmQuery("products", () => listProducts());
  const [q, setQ] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [adjust, setAdjust] = useState<Row | null>(null);
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const rows = useMemo(
    () =>
      (products.data ?? []).filter((item) => {
        if (activeOnly && !item.active) return false;
        const hay = `${item.name} ${item.sku} ${item.category}`.toLowerCase();
        return hay.includes(q.trim().toLowerCase());
      }),
    [products.data, q, activeOnly],
  );
  const stockValue = (products.data ?? []).reduce((sum, item) => sum + Math.round((item.stockMilli * item.purchasePaise) / 1000), 0);
  const editor = can(role, ["warehouse"]);

  const save = async () => {
    if (!form) return;
    const payload = {
      id: form.id,
      sku: form.sku,
      name: form.name,
      category: form.category,
      hsn: form.hsn,
      unit: form.unit,
      mrpPaise: rupeesToPaise(form.mrp),
      ratePaise: rupeesToPaise(form.rate),
      purchasePaise: rupeesToPaise(form.cost),
      gstRate: Number(form.gst),
      stockMilli: qtyToMilli(form.stock || "0"),
      reorderMilli: qtyToMilli(form.reorder || "0"),
      rack: form.rack,
    };
    try {
      const outcome = await runOrQueue("product", payload, () => saveProduct({ data: payload }));
      toast.success(outcome.queued ? tx("queuedBill") : tx("savedOk"));
      setForm(null);
      await queryClient.invalidateQueries({ queryKey: ["pulse"] });
    } catch (error) {
      toast.error(explain(lang, error));
    }
  };

  const applyAdjust = async () => {
    if (!adjust) return;
    const payload = { productId: adjust.id, qtyMilli: qtyToMilli(delta), reason };
    try {
      const outcome = await runOrQueue("stock", payload, () => adjustStock({ data: payload }));
      toast.success(outcome.queued ? tx("queuedBill") : tx("stockSaved"));
      setAdjust(null);
      setDelta("");
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["pulse"] });
    } catch (error) {
      toast.error(explain(lang, error));
    }
  };

  return (
    <div>
      <PageTitle
        title={tx("stock")}
        hint={`${tx("stockValue")} ${inr(stockValue)}`}
        action={editor ? <Button onClick={() => setForm({ ...blank })}>{tx("newItem")}</Button> : null}
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <TextInput value={q} onChange={(event) => setQ(event.target.value)} placeholder={tx("searchItem")} className="max-w-sm" />
        <Button variant="line" onClick={() => setActiveOnly((value) => !value)}>{activeOnly ? tx("activeOnly") : tx("showAll")}</Button>
      </div>
      {rows.length === 0 ? <EmptyState title={tx("emptyStock")} body={tx("addItem")} /> : null}
      <div className="grid gap-2">
        {rows.map((item) => {
          const low = item.stockMilli <= item.reorderMilli;
          return (
            <article key={item.id} className="grid gap-2 rounded-xl border border-line bg-surface p-3 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <p className="font-medium">{item.name} {!item.active ? <span className="text-sm text-muted">· {tx("inactive")}</span> : null}</p>
                <p className="text-sm text-muted">{item.sku} · {item.category} · HSN {item.hsn || "-"} · GST {item.gstRate}%</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className={low ? "text-danger tabular-nums" : "tabular-nums"}>{qtyLabel(item.stockMilli)} {item.unit}</p>
                <p className="tabular-nums text-muted">{inr(item.ratePaise)}</p>
                {editor ? (
                  <>
                    <Button variant="line" onClick={() => setAdjust(item)}>{tx("adjust")}</Button>
                    <Button variant="ghost" onClick={() => setForm({
                      id: item.id,
                      sku: item.sku,
                      name: item.name,
                      category: item.category,
                      hsn: item.hsn,
                      unit: item.unit,
                      mrp: (item.mrpPaise / 100).toFixed(2),
                      rate: (item.ratePaise / 100).toFixed(2),
                      cost: (item.purchasePaise / 100).toFixed(2),
                      gst: String(item.gstRate),
                      stock: qtyLabel(item.stockMilli),
                      reorder: qtyLabel(item.reorderMilli),
                      rack: item.rack,
                    })}>{tx("edit")}</Button>
                    <Button variant="ghost" onClick={() => void setProductActive({ data: { id: item.id, active: !item.active } }).then(() => queryClient.invalidateQueries({ queryKey: ["pulse"] }))}>
                      {item.active ? tx("deactivate") : tx("active")}
                    </Button>
                  </>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? tx("editItem") : tx("newItem")}>
        {form ? (
          <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <Field label={tx("item")}><TextInput required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tx("sku")}><TextInput value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} /></Field>
              <Field label={tx("category")}>
                <TextInput list="cats" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
                <datalist id="cats">{DEFAULT_CATEGORIES.map((cat) => <option key={cat} value={cat} />)}</datalist>
              </Field>
              <Field label={tx("hsn")}><TextInput value={form.hsn} onChange={(event) => setForm({ ...form, hsn: event.target.value })} /></Field>
              <Field label={tx("unit")}>
                <SelectInput value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })}>
                  {["PCS", "BOX", "KG", "LTR", "PKT"].map((unit) => <option key={unit}>{unit}</option>)}
                </SelectInput>
              </Field>
              <Field label={tx("mrp")}><TextInput inputMode="decimal" value={form.mrp} onChange={(event) => setForm({ ...form, mrp: event.target.value })} /></Field>
              <Field label={tx("rateEx")}><TextInput inputMode="decimal" value={form.rate} onChange={(event) => setForm({ ...form, rate: event.target.value })} /></Field>
              <Field label={tx("cost")}><TextInput inputMode="decimal" value={form.cost} onChange={(event) => setForm({ ...form, cost: event.target.value })} /></Field>
              <Field label={tx("gst")}>
                <SelectInput value={form.gst} onChange={(event) => setForm({ ...form, gst: event.target.value })}>
                  {GST_RATES.map((rate) => <option key={rate} value={rate}>{rate}</option>)}
                </SelectInput>
              </Field>
              {!form.id ? <Field label={tx("onHand")}><TextInput inputMode="decimal" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} /></Field> : null}
              <Field label={tx("reorder")}><TextInput inputMode="decimal" value={form.reorder} onChange={(event) => setForm({ ...form, reorder: event.target.value })} /></Field>
              <Field label={tx("rack")}><TextInput value={form.rack} onChange={(event) => setForm({ ...form, rack: event.target.value })} /></Field>
            </div>
            <Button type="submit">{tx("saveItem")}</Button>
          </form>
        ) : null}
      </Modal>
      <Modal open={Boolean(adjust)} onClose={() => setAdjust(null)} title={tx("adjust")}>
        {adjust ? (
          <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void applyAdjust(); }}>
            <p className="text-sm text-muted">{adjust.name} · {tx("currentStock")} {qtyLabel(adjust.stockMilli)}</p>
            <p className="text-sm text-muted">{tx("adjustHint")}</p>
            <Field label={tx("delta")}><TextInput required inputMode="decimal" value={delta} onChange={(event) => setDelta(event.target.value)} placeholder="-2 or 5" /></Field>
            <Field label={tx("reason")}><TextInput required value={reason} onChange={(event) => setReason(event.target.value)} placeholder={tx("reasonPh")} /></Field>
            <Button type="submit">{tx("saveAdjust")}</Button>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
