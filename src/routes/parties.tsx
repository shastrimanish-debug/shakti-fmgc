import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { can, Shell, useFirm } from "@/components/shell";
import { Button, EmptyState, Field, Modal, PageTitle, SelectInput, TextInput } from "@/components/ui";
import { inr, rupeesToPaise, STATES, stateName } from "@/lib/domain";
import { explain } from "@/lib/i18n";
import { runOrQueue } from "@/lib/offline";
import { usePrefs } from "@/lib/prefs";
import { useFirmQuery } from "@/lib/queries";
import { listParties, saveParty } from "@/lib/shakti-api";

export const Route = createFileRoute("/parties")({
  component: () => (
    <Shell>
      <Parties />
    </Shell>
  ),
});

const blank = { id: "", kind: "customer", name: "", gstin: "", stateCode: "09", phone: "", address: "", opening: "" };

function Parties() {
  const { tx, lang } = usePrefs();
  const { role, company } = useFirm();
  const queryClient = useQueryClient();
  const parties = useFirmQuery("parties", () => listParties());
  const [q, setQ] = useState("");
  const [form, setForm] = useState<typeof blank | null>(null);
  const rows = useMemo(
    () => (parties.data ?? []).filter((item) => `${item.name} ${item.phone} ${item.gstin}`.toLowerCase().includes(q.trim().toLowerCase())),
    [parties.data, q],
  );
  const editor = can(role, ["billing", "sales"]);
  const save = async () => {
    if (!form) return;
    const payload = {
      id: form.id,
      kind: form.kind,
      name: form.name,
      gstin: form.gstin,
      stateCode: form.stateCode,
      phone: form.phone,
      address: form.address,
      openingPaise: rupeesToPaise(form.opening),
    };
    try {
      const outcome = await runOrQueue("party", payload, () => saveParty({ data: payload }));
      toast.success(outcome.queued ? tx("queuedBill") : tx("savedOk"));
      setForm(null);
      await queryClient.invalidateQueries({ queryKey: ["pulse"] });
    } catch (error) {
      toast.error(explain(lang, error));
    }
  };
  return (
    <div>
      <PageTitle title={tx("parties")} action={editor ? <Button onClick={() => setForm({ ...blank, stateCode: company.stateCode })}>{tx("newParty")}</Button> : null} />
      <TextInput value={q} onChange={(event) => setQ(event.target.value)} placeholder={tx("searchParty")} className="mb-3 max-w-sm" />
      {rows.length === 0 ? <EmptyState title={tx("emptyParty")} body={tx("newParty")} /> : null}
      <div className="grid gap-2">
        {rows.map((party) => (
          <article key={party.id} className="grid gap-2 rounded-xl border border-line bg-surface p-3 sm:grid-cols-[1fr_auto] sm:items-center">
            <div>
              <p className="font-medium">{party.name}</p>
              <p className="text-sm text-muted">{party.kind === "supplier" ? tx("supplier") : tx("customer")} · {party.gstin || tx("unreg")} · {company.country === "IN" ? stateName(party.stateCode) : party.stateCode}</p>
            </div>
            <div className="flex items-center gap-3">
              <p className="tabular-nums">{inr(party.balancePaise)}</p>
              {editor ? (
                <Button variant="ghost" onClick={() => setForm({
                  id: party.id,
                  kind: party.kind,
                  name: party.name,
                  gstin: party.gstin,
                  stateCode: party.stateCode || company.stateCode,
                  phone: party.phone,
                  address: party.address,
                  opening: (party.openingPaise / 100).toFixed(2),
                })}>{tx("edit")}</Button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? tx("editParty") : tx("newParty")}>
        {form ? (
          <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <Field label={tx("kind")}>
              <SelectInput value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
                <option value="customer">{tx("customer")}</option>
                <option value="supplier">{tx("supplier")}</option>
              </SelectInput>
            </Field>
            <Field label={tx("party")}><TextInput required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label={company.country === "IN" ? tx("gstin") : tx("taxId")}><TextInput value={form.gstin} onChange={(event) => setForm({ ...form, gstin: event.target.value.toUpperCase() })} placeholder={tx("optional")} /></Field>
            {company.country === "IN" ? (
              <Field label={tx("state")}>
                <SelectInput value={form.stateCode} onChange={(event) => setForm({ ...form, stateCode: event.target.value })}>
                  {STATES.map((state) => <option key={state.code} value={state.code}>{state.name}</option>)}
                </SelectInput>
              </Field>
            ) : (
              <Field label={tx("region")}>
                <TextInput value={form.stateCode} onChange={(event) => setForm({ ...form, stateCode: event.target.value })} />
              </Field>
            )}
            <Field label={tx("phone")}><TextInput value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
            <Field label={tx("address")}><TextInput value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></Field>
            <Field label={tx("opening")}><TextInput inputMode="decimal" value={form.opening} onChange={(event) => setForm({ ...form, opening: event.target.value })} placeholder={tx("openingPh")} /></Field>
            <Button type="submit">{tx("saveParty")}</Button>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
