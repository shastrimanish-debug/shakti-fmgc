import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { can, Shell, useFirm, useSync } from "@/components/shell";
import { Button, Field, PageTitle, SelectInput, TextInput } from "@/components/ui";
import { STATES } from "@/lib/domain";
import { explain } from "@/lib/i18n";
import { readOutbox } from "@/lib/offline";
import { THEMES, usePrefs, type Theme } from "@/lib/prefs";
import { setMemberRole, updateCompany } from "@/lib/shakti-api";
import { COUNTRIES } from "@/lib/world";
import { LangMenu } from "@/components/lang-menu";

export const Route = createFileRoute("/settings")({
  component: () => (
    <Shell>
      <SettingsPage />
    </Shell>
  ),
});

function SettingsPage() {
  const { tx, lang, theme, setTheme, cols, setCols } = usePrefs();
  const { company, role, members, reload } = useFirm();
  const { queued, flush } = useSync();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: company.name,
    legalName: company.legalName,
    gstin: company.gstin,
    country: company.country || "IN",
    currency: company.currency || "INR",
    stateCode: company.stateCode,
    region: company.country === "IN" ? "" : company.stateName,
    address: company.address,
    phone: company.phone,
    email: company.email,
    prefix: company.invoicePrefix,
  });
  const owner = can(role, []);
  const stuck = readOutbox().filter((item) => item.error);
  const saveFirm = async () => {
    try {
      await updateCompany({ data: form });
      toast.success(tx("firmSaved"));
      await reload();
      await queryClient.invalidateQueries({ queryKey: ["pulse"] });
    } catch (error) {
      toast.error(explain(lang, error));
    }
  };
  return (
    <div className="grid gap-6">
      <PageTitle title={tx("settings")} hint={tx("thisDevice")} />
      <section>
        <h2 className="font-display text-xl">{tx("themeTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{tx("themeLead")}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {THEMES.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setTheme(id)}
              className={theme === id ? "rounded-xl border-2 border-primary bg-surface p-3 text-left" : "rounded-xl border border-line bg-surface p-3 text-left"}
            >
              <span className="mb-2 block h-8 rounded-sm" style={{ background: swatch(id) }} />
              <span className="text-sm font-medium">{tx(`theme_${id}`)}</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2 className="font-display text-xl">{tx("langTitle")}</h2>
        <div className="mt-3 max-w-md">
          <LangMenu />
        </div>
      </section>
      <section>
        <h2 className="font-display text-xl">{tx("printerTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{tx("printerHelp")}</p>
        <div className="mt-2 grid max-w-md grid-cols-2 gap-2">
          <Button variant={cols === 80 ? "primary" : "line"} onClick={() => setCols(80)}>{tx("cols80")}</Button>
          <Button variant={cols === 136 ? "primary" : "line"} onClick={() => setCols(136)}>{tx("cols136")}</Button>
        </div>
      </section>
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-xl">{tx("codeLead")}</h2>
        <p className="mt-1 text-sm text-muted">{tx("joinHelp")}</p>
        <p className="mt-3 font-display text-3xl tracking-[0.2em]">{company.joinCode}</p>
        <Button className="mt-3" variant="line" onClick={() => void navigator.clipboard.writeText(company.joinCode).then(() => toast.success(tx("copied")))}>{tx("copyCode")}</Button>
      </section>
      <section>
        <h2 className="font-display text-xl">{tx("members")}</h2>
        <p className="mt-1 text-sm text-muted">{tx("roleHint")}</p>
        <div className="mt-3 grid gap-2">
          {members.map((member) => (
            <div key={member.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-3">
              <div>
                <p className="font-medium">{member.displayName || member.userId}</p>
                <p className="text-sm text-muted">{tx("yourRole")}: {roleLabel(tx, member.role)}</p>
              </div>
              {owner ? (
                <SelectInput
                  className="max-w-40"
                  value={member.role}
                  onChange={(event) => {
                    void setMemberRole({ data: { userId: member.userId, role: event.target.value } })
                      .then(async () => {
                        toast.success(tx("roleSaved"));
                        await reload();
                      })
                      .catch((error) => toast.error(explain(lang, error)));
                  }}
                >
                  {["owner", "billing", "warehouse", "sales"].map((value) => (
                    <option key={value} value={value}>{roleLabel(tx, value)}</option>
                  ))}
                </SelectInput>
              ) : null}
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="font-display text-xl">{tx("companyTitle")}</h2>
        {owner ? (
          <form className="mt-3 grid gap-3" onSubmit={(event) => { event.preventDefault(); void saveFirm(); }}>
            <Field label={tx("firmName")}><TextInput value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label={tx("legalName")}><TextInput value={form.legalName} onChange={(event) => setForm({ ...form, legalName: event.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tx("country")}>
                <SelectInput value={form.country} onChange={(event) => {
                  const country = event.target.value;
                  const known = COUNTRIES.find((item) => item.code === country);
                  setForm({ ...form, country, currency: known?.currency ?? form.currency });
                }}>
                  {COUNTRIES.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
                </SelectInput>
              </Field>
              <Field label={tx("currency")}>
                <SelectInput value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
                  {[...new Set(COUNTRIES.map((country) => country.currency))].sort().map((code) => <option key={code} value={code}>{code}</option>)}
                </SelectInput>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={form.country === "IN" ? tx("gstin") : tx("taxId")}><TextInput value={form.gstin} onChange={(event) => setForm({ ...form, gstin: event.target.value.toUpperCase() })} /></Field>
              <Field label={tx("prefix")}><TextInput value={form.prefix} onChange={(event) => setForm({ ...form, prefix: event.target.value.toUpperCase() })} /></Field>
            </div>
            {form.country === "IN" ? (
              <Field label={tx("state")}>
                <SelectInput value={form.stateCode} onChange={(event) => setForm({ ...form, stateCode: event.target.value })}>
                  {STATES.map((state) => <option key={state.code} value={state.code}>{state.name}</option>)}
                </SelectInput>
              </Field>
            ) : (
              <Field label={tx("region")}>
                <TextInput value={form.region} onChange={(event) => setForm({ ...form, region: event.target.value })} />
              </Field>
            )}
            <Field label={tx("address")}><TextInput value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tx("phone")}><TextInput value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
              <Field label={tx("email")}><TextInput value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
            </div>
            <Button type="submit">{tx("update")}</Button>
          </form>
        ) : (
          <p className="mt-2 text-sm text-muted">{tx("needOwner")}</p>
        )}
      </section>
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-xl">{tx("pendingSync")}</h2>
        <p className="mt-1 text-sm text-muted">{queued ? `${tx("queuedLead")} ${queued}` : tx("liveSync")}</p>
        {stuck.length ? <p className="mt-2 text-sm text-danger">{tx("outboxErrors")}</p> : null}
        <Button className="mt-3" variant="line" onClick={() => void flush()}>{tx("syncNow")}</Button>
      </section>
    </div>
  );
}

function roleLabel(tx: (key: "owner" | "billingRole" | "warehouse" | "salesRole") => string, role: string) {
  if (role === "owner") return tx("owner");
  if (role === "billing") return tx("billingRole");
  if (role === "warehouse") return tx("warehouse");
  return tx("salesRole");
}

function swatch(theme: Theme) {
  const map: Record<Theme, string> = {
    kesar: "#8c3a12",
    neel: "#1e3a8a",
    tulsi: "#1f6b45",
    chandan: "#6b4f2a",
    moti: "#334155",
    gulab: "#9f1239",
    aasmaan: "#0f4c81",
    haldi: "#7a4e00",
    nariyal: "#0f5c57",
    geru: "#8f2d2d",
  };
  return map[theme];
}
