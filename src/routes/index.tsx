import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Shell, useSync } from "@/components/shell";
import { PageTitle, Stat } from "@/components/ui";
import { addDays, businessToday, formatInDate, inr, qtyLabel } from "@/lib/domain";
import { usePrefs } from "@/lib/prefs";
import { useFirmQuery } from "@/lib/queries";
import { getDashboard } from "@/lib/shakti-api";

export const Route = createFileRoute("/")({
  component: () => (
    <Shell>
      <Home />
    </Shell>
  ),
});

function Home() {
  const { tx } = usePrefs();
  const { offline, queued } = useSync();
  const dash = useFirmQuery("dash", () => getDashboard());
  if (dash.isPending && !dash.data) {
    return <p className="text-sm text-muted">{tx("loading")}</p>;
  }
  const today = businessToday();
  const series = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(today, index - 6);
    const found = dash.data?.series.find((row) => row.day === day);
    return { label: format(parseISO(day), "d MMM"), totalPaise: found?.totalPaise ?? 0 };
  });
  return (
    <div>
      <PageTitle title={tx("hello")} hint={tx("dashHint")} action={<Link to="/chitra" className="press inline-flex h-11 items-center rounded-sm bg-primary px-4 text-sm text-on-primary">{tx("openChitra")}</Link>} />
      {offline ? <p className="mb-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm">{tx("offlineLead")}</p> : null}
      {queued > 0 ? <p className="mb-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm">{tx("queuedLead")} {queued}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={tx("todaySale")} value={inr(dash.data?.todayPaise ?? 0)} hint={`${dash.data?.todayBills ?? 0} ${tx("billsCount")}`} />
        <Stat label={tx("monthSale")} value={inr(dash.data?.monthPaise ?? 0)} hint={`${dash.data?.monthBills ?? 0} ${tx("billsCount")}`} />
        <Stat label={tx("due")} value={inr(dash.data?.duePaise ?? 0)} hint={tx("dueHint")} />
        <Stat label={tx("lowStock")} value={String(dash.data?.lowCount ?? 0)} hint={tx("lowList")} />
      </div>
      <section className="panel mt-4 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-xl">{tx("sevenDays")}</h2>
        <div className="mt-3 h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series}>
              <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(value) => inr(Number(value))} cursor={{ fill: "var(--surface-2)" }} />
              <Bar dataKey="totalPaise" fill="var(--primary)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 font-display text-xl">{tx("recentBills")}</h2>
          {(dash.data?.recent ?? []).length === 0 ? <p className="text-sm text-muted">{tx("noBills")}</p> : null}
          <div className="grid gap-2">
            {(dash.data?.recent ?? []).map((bill) => (
              <Link key={bill.id} to="/print/$id" params={{ id: bill.id }} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-3">
                <span>
                  <span className="block font-medium">{bill.partyName}</span>
                  <span className="text-sm text-muted">{bill.number} · {formatInDate(bill.invoiceDate)}</span>
                </span>
                <span className="tabular-nums">{inr(bill.totalPaise)}</span>
              </Link>
            ))}
          </div>
        </section>
        <section>
          <h2 className="mb-2 font-display text-xl">{tx("lowStock")}</h2>
          {(dash.data?.low ?? []).length === 0 ? <p className="text-sm text-muted">{tx("noLow")}</p> : null}
          <div className="grid gap-2">
            {(dash.data?.low ?? []).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-3">
                <span className="font-medium">{item.name}</span>
                <span className="text-sm text-danger tabular-nums">{qtyLabel(item.stockMilli)} {item.unit}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
