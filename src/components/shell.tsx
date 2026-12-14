import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  MessageCircle,
  Package,
  Receipt,
  Settings,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { UserButton, RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { STATES, setActiveCurrency } from "@/lib/domain";
import { explain } from "@/lib/i18n";
import { readOutbox } from "@/lib/offline";
import { flushOutbox } from "@/lib/flush";
import { usePrefs } from "@/lib/prefs";
import { COUNTRIES } from "@/lib/world";
import { createCompany, getPulse, getWorkspace, joinCompany } from "@/lib/shakti-api";
import { Button, Field, SelectInput, TextInput } from "@/components/ui";
import { LangMenu } from "@/components/lang-menu";
import { cn } from "@/lib/cn";

type Company = NonNullable<Awaited<ReturnType<typeof getWorkspace>>["company"]>;
type Member = Awaited<ReturnType<typeof getWorkspace>>["members"][number];

type FirmValue = {
  company: Company;
  role: string;
  displayName: string;
  members: Member[];
  reload: () => Promise<void>;
};

const FirmCtx = createContext<FirmValue | null>(null);
export function useFirm() {
  const value = useContext(FirmCtx);
  if (!value) throw new Error("firm");
  return value;
}

type SyncValue = { rev: number; offline: boolean; queued: number; flush: () => Promise<void> };
const SyncCtx = createContext<SyncValue>({ rev: 0, offline: false, queued: 0, flush: async () => {} });
export function useSync() {
  return useContext(SyncCtx);
}

export function can(role: string, roles: string[]) {
  return role === "owner" || roles.includes(role);
}

function Mark({ className }: { className: string }) {
  const { lang } = usePrefs();
  const devanagari = lang === "hi" || lang === "mr" || lang === "ne";
  return <p className={className}>{devanagari ? "शक्ति" : "SHAKTI"}</p>;
}

function Boot() {
  const { tx } = usePrefs();
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-6 text-center text-ink">
      <div>
        <Mark className="font-display text-5xl" />
        <p className="mt-2 text-sm tracking-[0.18em] text-muted">{tx("powered")}</p>
        <p className="mt-4 text-sm text-muted">{tx("boot")}</p>
      </div>
    </main>
  );
}

export function RequireFirm({ children, chrome = true }: { children: ReactNode; chrome?: boolean }) {
  const { user, isPending } = useCurrentUserState();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || isPending) return <Boot />;
  if (!user) return <RedirectToSignIn />;
  return <FirmGate chrome={chrome}>{children}</FirmGate>;
}

function FirmGate({ children, chrome }: { children: ReactNode; chrome: boolean }) {
  const { tx, lang } = usePrefs();
  const queryClient = useQueryClient();
  const workspace = useQuery({ queryKey: ["ws"], queryFn: () => getWorkspace() });
  if (workspace.isLoading) return <Boot />;
  if (workspace.isError) {
    return (
      <main className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <p className="font-display text-2xl">{tx("errorTitle")}</p>
          <p className="mt-2 text-sm text-muted">{explain(lang, workspace.error)}</p>
          <Button className="mt-4" onClick={() => void workspace.refetch()}>
            {tx("tryAgain")}
          </Button>
        </div>
      </main>
    );
  }
  if (!workspace.data?.company || !workspace.data.role) return <Onboarding />;
  const firm: FirmValue = {
    company: workspace.data.company,
    role: workspace.data.role,
    displayName: workspace.data.displayName ?? "",
    members: workspace.data.members,
    reload: async () => {
      await queryClient.invalidateQueries({ queryKey: ["ws"] });
    },
  };
  return (
    <FirmCtx.Provider value={firm}>
      <MoneyScope currency={firm.company.currency} />
      <LiveSync>{chrome ? <Frame>{children}</Frame> : children}</LiveSync>
    </FirmCtx.Provider>
  );
}

function MoneyScope({ currency }: { currency: string }) {
  setActiveCurrency(currency || "INR");
  return null;
}

function LiveSync({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [offline, setOffline] = useState(false);
  const [queued, setQueued] = useState(0);
  const pulse = useQuery({
    queryKey: ["pulse"],
    queryFn: () => getPulse(),
    refetchInterval: () => (document.visibilityState === "visible" ? 4000 : false),
  });
  const flush = async () => {
    await flushOutbox();
    setQueued(readOutbox().length);
    await queryClient.invalidateQueries({ queryKey: ["pulse"] });
  };
  useEffect(() => {
    const sync = () => {
      setOffline(!navigator.onLine);
      setQueued(readOutbox().length);
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  useEffect(() => {
    if (!offline) void flush();
    // flush when coming online
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline]);
  const value = useMemo<SyncValue>(
    () => ({ rev: pulse.data?.syncRev ?? 0, offline: offline || pulse.isError, queued, flush }),
    [pulse.data?.syncRev, pulse.isError, offline, queued],
  );
  return <SyncCtx.Provider value={value}>{children}</SyncCtx.Provider>;
}

const NAV = [
  { to: "/", key: "home", icon: LayoutDashboard },
  { to: "/inventory", key: "stock", icon: Package },
  { to: "/billing", key: "bill", icon: Receipt },
  { to: "/parties", key: "parties", icon: Users },
  { to: "/purchases", key: "purchase", icon: Truck },
  { to: "/payments", key: "payments", icon: Wallet },
  { to: "/reports", key: "reports", icon: BarChart3 },
  { to: "/chitra", key: "chitra", icon: MessageCircle },
  { to: "/settings", key: "settings", icon: Settings },
] as const;

function Frame({ children }: { children: ReactNode }) {
  const { tx } = usePrefs();
  const { company } = useFirm();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const [more, setMore] = useState(false);
  const main = NAV.slice(0, 4);
  const extra = NAV.slice(4);
  return (
    <div className="min-h-screen bg-bg text-ink">
      <div className="h-1 bg-primary" />
      <aside className="shell-side no-print fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-line bg-surface md:flex">
        <div className="px-4 pt-5">
          <Mark className="font-display text-3xl leading-none" />
          <p className="mt-1 text-xs text-muted">{tx("powered")}</p>
          <p className="mt-4 truncate text-sm font-medium">{company.name}</p>
        </div>
        <nav className="mt-4 grid gap-1 px-2">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = item.to === "/" ? path === "/" : path.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-sm px-3 text-sm",
                  active ? "bg-primary text-on-primary" : "text-ink hover:bg-surface-2",
                )}
              >
                <Icon className="size-4" />
                {tx(item.key)}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto grid gap-3 p-4">
          <SyncPill />
          <UserButton />
        </div>
      </aside>
      <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface px-4 md:hidden">
        <div>
          <Mark className="font-display text-xl leading-none" />
          <p className="text-xs text-muted">{company.name}</p>
        </div>
        <SyncPill />
      </header>
      <main className="shell-main mx-auto w-full max-w-6xl px-4 py-4 pb-24 md:py-6 md:pr-6 md:pb-8 md:pl-64">
        {children}
      </main>
      <nav className="no-print safe-bottom fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface md:hidden">
        {main.map((item) => {
          const Icon = item.icon;
          const active = item.to === "/" ? path === "/" : path.startsWith(item.to);
          return (
            <Link key={item.to} to={item.to} className={cn("grid h-16 place-items-center text-xs", active ? "text-primary" : "text-muted")}>
              <Icon className="size-5" />
              {tx(item.key)}
            </Link>
          );
        })}
        <button type="button" className="grid h-16 place-items-center text-xs text-muted" onClick={() => setMore(true)}>
          <ClipboardList className="size-5" />
          {tx("more")}
        </button>
      </nav>
      {more ? (
        <div className="fixed inset-0 z-30 bg-ink/40 md:hidden" onClick={() => setMore(false)}>
          <div className="panel absolute inset-x-3 bottom-20 rounded-xl border border-line bg-surface p-3" onClick={(event) => event.stopPropagation()}>
            <p className="px-2 pb-2 font-display text-xl">{tx("moreTitle")}</p>
            {extra.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.to} to={item.to} onClick={() => setMore(false)} className="flex h-11 items-center gap-3 rounded-sm px-2 text-sm">
                  <Icon className="size-4" />
                  {tx(item.key)}
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SyncPill() {
  const { tx } = usePrefs();
  const { offline, queued, flush, rev } = useSync();
  return (
    <button type="button" onClick={() => void flush()} className="press inline-flex h-9 items-center gap-2 rounded-sm px-2 text-xs text-muted">
      <span className={cn("size-2 rounded-full", offline ? "bg-warn" : "bg-good")} />
      {offline ? tx("offline") : tx("live")}
      {queued > 0 ? ` · ${queued}` : ""}
      <span className="sr-only">{rev}</span>
    </button>
  );
}

function Onboarding() {
  const { tx, lang } = usePrefs();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [busy, setBusy] = useState(false);
  const [seed, setSeed] = useState(() => {
    const region = typeof navigator !== "undefined" ? navigator.language.split("-")[1]?.toUpperCase() : "";
    return region === "IN";
  });
  const [form, setForm] = useState(() => {
    const region = typeof navigator !== "undefined" ? navigator.language.split("-")[1]?.toUpperCase() : "";
    const known = COUNTRIES.find((country) => country.code === region);
    const country = known?.code ?? "US";
    return {
      name: "",
      legalName: "",
      gstin: "",
      country,
      currency: known?.currency ?? "USD",
      stateCode: country === "IN" ? "09" : "",
      region: "",
      address: "",
      phone: "",
      email: "",
      displayName: "",
      prefix: country === "IN" ? "SS" : "INV",
      code: "",
    };
  });
  const set = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const india = form.country === "IN";
  const submit = async () => {
    setBusy(true);
    try {
      if (mode === "join") {
        await joinCompany({ data: { code: form.code, displayName: form.displayName } });
        toast.success(tx("joined"));
      } else {
        await createCompany({
          data: {
            name: form.name,
            legalName: form.legalName,
            gstin: form.gstin,
            country: form.country,
            currency: form.currency,
            stateCode: form.stateCode,
            region: form.region,
            address: form.address,
            phone: form.phone,
            email: form.email,
            displayName: form.displayName,
            prefix: form.prefix,
            seed,
          },
        });
        toast.success(tx("created"));
      }
      await queryClient.invalidateQueries({ queryKey: ["ws"] });
    } catch (error) {
      toast.error(explain(lang, error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="min-h-screen bg-bg px-4 py-8 text-ink">
      <div className="mx-auto grid w-full max-w-3xl gap-6">
        <header className="grid gap-4 sm:grid-cols-[1fr_16rem] sm:items-end">
          <div>
            <Mark className="font-display text-5xl" />
            <p className="mt-1 text-sm text-muted">{tx("powered")}</p>
            <h1 className="mt-4 font-display text-3xl">{tx("makeFirm")}</h1>
            <p className="mt-2 max-w-xl text-sm text-muted">{tx("onboardingLead")}</p>
          </div>
          <LangMenu />
        </header>
        <div className="grid grid-cols-2 gap-2">
          <Button variant={mode === "create" ? "primary" : "line"} onClick={() => setMode("create")}>{tx("createFirm")}</Button>
          <Button variant={mode === "join" ? "primary" : "line"} onClick={() => setMode("join")}>{tx("joinFirm")}</Button>
        </div>
        <form
          className="panel grid gap-3 rounded-xl border border-line bg-surface p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field label={tx("yourName")}>
            <TextInput value={form.displayName} onChange={(event) => set("displayName", event.target.value)} />
          </Field>
          {mode === "join" ? (
            <Field label={tx("joinCode")}>
              <TextInput value={form.code} onChange={(event) => set("code", event.target.value.toUpperCase())} placeholder={tx("enterCode")} autoCapitalize="characters" />
            </Field>
          ) : (
            <>
              <Field label={tx("firmName")}>
                <TextInput required value={form.name} onChange={(event) => set("name", event.target.value)} />
              </Field>
              <Field label={tx("legalName")}>
                <TextInput value={form.legalName} onChange={(event) => set("legalName", event.target.value)} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tx("country")}>
                  <SelectInput
                    value={form.country}
                    onChange={(event) => {
                      const country = event.target.value;
                      const known = COUNTRIES.find((item) => item.code === country);
                      setForm((prev) => ({
                        ...prev,
                        country,
                        currency: known?.currency ?? prev.currency,
                        prefix: prev.prefix === "SS" || prev.prefix === "INV" ? (country === "IN" ? "SS" : "INV") : prev.prefix,
                        stateCode: country === "IN" ? prev.stateCode || "09" : "",
                      }));
                    }}
                  >
                    {COUNTRIES.map((country) => (
                      <option key={country.code} value={country.code}>{country.name}</option>
                    ))}
                  </SelectInput>
                </Field>
                <Field label={tx("currency")}>
                  <SelectInput value={form.currency} onChange={(event) => set("currency", event.target.value)}>
                    {[...new Set(COUNTRIES.map((country) => country.currency))].sort().map((code) => (
                      <option key={code} value={code}>{code}</option>
                    ))}
                  </SelectInput>
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={india ? tx("gstin") : tx("taxId")}>
                  <TextInput value={form.gstin} onChange={(event) => set("gstin", event.target.value.toUpperCase())} placeholder={india ? tx("gstinPh") : tx("optional")} />
                </Field>
                <Field label={tx("prefix")}>
                  <TextInput value={form.prefix} onChange={(event) => set("prefix", event.target.value.toUpperCase())} />
                </Field>
              </div>
              {india ? (
                <Field label={tx("state")}>
                  <SelectInput value={form.stateCode} onChange={(event) => set("stateCode", event.target.value)}>
                    {STATES.map((state) => (
                      <option key={state.code} value={state.code}>{state.code} · {state.name}</option>
                    ))}
                  </SelectInput>
                </Field>
              ) : (
                <Field label={tx("region")}>
                  <TextInput value={form.region} onChange={(event) => set("region", event.target.value)} placeholder={tx("statePh")} />
                </Field>
              )}
              <Field label={tx("address")}>
                <TextInput value={form.address} onChange={(event) => set("address", event.target.value)} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tx("phone")}>
                  <TextInput value={form.phone} onChange={(event) => set("phone", event.target.value)} inputMode="tel" />
                </Field>
                <Field label={tx("email")}>
                  <TextInput value={form.email} onChange={(event) => set("email", event.target.value)} inputMode="email" />
                </Field>
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" className="mt-1 size-4" checked={seed} onChange={(event) => setSeed(event.target.checked)} />
                <span>
                  <span className="font-medium">{tx("seedCatalog")}</span>
                  <span className="mt-1 block text-muted">{tx("catalogNote")}</span>
                </span>
              </label>
            </>
          )}
          <Button type="submit" disabled={busy}>{busy ? tx("working") : mode === "join" ? tx("join") : tx("create")}</Button>
        </form>
      </div>
    </main>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return <RequireFirm>{children}</RequireFirm>;
}
