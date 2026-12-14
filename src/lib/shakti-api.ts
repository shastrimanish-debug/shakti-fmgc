import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { SEED_PARTIES, SEED_PRODUCTS } from "@/lib/catalog";
import { getSql, type Sql } from "@/lib/db";
import {
  GSTIN_RE,
  GST_RATES,
  businessToday,
  fiscalLabel,
  monthStart,
  stateName,
  summarize,
  type GstRate,
  type LineInput,
} from "@/lib/domain";
import { POST_INVOICE_SQL } from "@/lib/invoice-sql";
import { countryOf, currencyOf } from "@/lib/world";

type Scope = {
  userId: string;
  role: string;
  displayName: string;
  companyId: string;
  name: string;
  legalName: string;
  gstin: string;
  stateCode: string;
  stateName: string;
  country: string;
  currency: string;
  address: string;
  phone: string;
  email: string;
  invoicePrefix: string;
  joinCode: string;
  syncRev: number;
};

function asObj(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object") return {};
  return input as Record<string, unknown>;
}

function str(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function int(value: unknown, min: number, max: number, fallback = 0): number {
  const n = Math.round(num(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function day(value: unknown): string {
  const text = str(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : businessToday();
}

function allow(role: string, roles: string[]) {
  if (role === "owner" || roles.includes(role)) return;
  throw new Error("FORBIDDEN");
}

async function scopeOf(userId: string): Promise<Scope | null> {
  const sql = await getSql();
  const rows = await sql<{
    user_id: string;
    role: string;
    display_name: string;
    id: string;
    name: string;
    legal_name: string;
    gstin: string;
    state_code: string;
    state_name: string;
    country_code: string;
    currency: string;
    address: string;
    phone: string;
    email: string;
    invoice_prefix: string;
    join_code: string;
    sync_rev: number;
  }>`
    select m.user_id, m.role, m.display_name,
           c.id, c.name, c.legal_name, c.gstin, c.state_code, c.state_name,
           c.country_code, c.currency,
           c.address, c.phone, c.email, c.invoice_prefix, c.join_code, c.sync_rev
    from members m
    join companies c on c.id = m.company_id
    where m.user_id = ${userId}
    limit 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    userId: row.user_id,
    role: row.role,
    displayName: row.display_name,
    companyId: row.id,
    name: row.name,
    legalName: row.legal_name,
    gstin: row.gstin,
    stateCode: row.state_code,
    stateName: row.state_name,
    country: row.country_code || "IN",
    currency: row.currency || "INR",
    address: row.address,
    phone: row.phone,
    email: row.email,
    invoicePrefix: row.invoice_prefix,
    joinCode: row.join_code,
    syncRev: num(row.sync_rev),
  };
}

async function requireScope(userId: string): Promise<Scope> {
  const scope = await scopeOf(userId);
  if (!scope) throw new Error("NO_COMPANY");
  return scope;
}

function companyView(scope: Scope) {
  return {
    id: scope.companyId,
    name: scope.name,
    legalName: scope.legalName,
    gstin: scope.gstin,
    stateCode: scope.stateCode,
    stateName: scope.stateName,
    country: scope.country,
    currency: scope.currency,
    address: scope.address,
    phone: scope.phone,
    email: scope.email,
    invoicePrefix: scope.invoicePrefix,
    joinCode: scope.joinCode,
    syncRev: scope.syncRev,
  };
}

async function bump(sql: Sql, companyId: string) {
  await sql`update companies set sync_rev = sync_rev + 1 where id = ${companyId}`;
}

function taxIdOf(value: unknown, country: string): string {
  const raw = str(value, 20).toUpperCase();
  if (!raw) return "";
  if (country === "IN") {
    if (!GSTIN_RE.test(raw)) throw new Error("BAD_GSTIN");
    return raw;
  }
  if (!/^[A-Z0-9][A-Z0-9./-]{1,19}$/.test(raw)) throw new Error("BAD_GSTIN");
  return raw;
}

function placeOf(country: string, stateCode: unknown, region: unknown): { code: string; name: string } {
  if (country === "IN") {
    const code = str(stateCode, 2) || "09";
    const name = stateName(code);
    if (name === code) throw new Error("required");
    return { code, name };
  }
  const name = str(region, 80) || str(stateCode, 80) || "—";
  const code = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || "XX";
  return { code, name };
}

function prefixOf(value: unknown): string {
  const prefix = str(value, 8).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return prefix || "INV";
}

function codeOf(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let code = "";
  for (const byte of bytes) code += alphabet[byte % alphabet.length];
  return code;
}

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const scope = await scopeOf(context.userId);
    if (!scope) return { company: null, role: null, displayName: null, members: [] as Member[] };
    const sql = await getSql();
    const members = await sql<{ user_id: string; role: string; display_name: string }>`
      select user_id, role, display_name from members
      where company_id = ${scope.companyId}
      order by created_at
    `;
    return {
      company: companyView(scope),
      role: scope.role,
      displayName: scope.displayName,
      members: members.map((member) => ({
        userId: member.user_id,
        role: member.role,
        displayName: member.display_name,
      })),
    };
  });

type Member = { userId: string; role: string; displayName: string };

export const createCompany = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const existing = await scopeOf(context.userId);
    if (existing) throw new Error("HAVE_COMPANY");
    const name = str(data.name, 80);
    if (name.length < 2) throw new Error("required");
    const legal = str(data.legalName, 120) || name;
    const country = countryOf(str(data.country, 2))?.code ?? "US";
    const currency = currencyOf(str(data.currency, 3), countryOf(country)?.currency ?? "USD");
    const gstin = taxIdOf(data.gstin, country);
    const place = placeOf(country, data.stateCode, data.region);
    const sql = await getSql();
    let joinCode = codeOf();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const hit = await sql`select 1 as one from companies where join_code = ${joinCode}`;
      if (!hit.length) break;
      joinCode = codeOf();
    }
    const id = crypto.randomUUID();
    await sql`
      insert into companies (
        id, name, legal_name, gstin, state_code, state_name, country_code, currency, address, phone, email,
        invoice_prefix, join_code, created_by
      ) values (
        ${id}, ${name}, ${legal}, ${gstin}, ${place.code}, ${place.name}, ${country}, ${currency},
        ${str(data.address, 200)}, ${str(data.phone, 20)}, ${str(data.email, 80)},
        ${prefixOf(data.prefix)}, ${joinCode}, ${context.userId}
      )
    `;
    await sql`
      insert into members (user_id, company_id, role, display_name)
      values (${context.userId}, ${id}, 'owner', ${str(data.displayName, 60) || name})
    `;
    if (data.seed !== false) {
      for (const product of SEED_PRODUCTS) {
        await sql`
          insert into products (
            id, company_id, sku, name, category, hsn, unit,
            mrp_paise, rate_paise, purchase_paise, gst_rate, stock_milli, reorder_milli
          ) values (
            ${crypto.randomUUID()}, ${id}, ${product.sku}, ${product.name}, ${product.category},
            ${product.hsn}, ${product.unit}, ${product.mrpPaise}, ${product.ratePaise},
            ${product.purchasePaise}, ${product.gstRate}, ${product.stockMilli}, ${product.reorderMilli}
          )
        `;
      }
      for (const party of SEED_PARTIES) {
        await sql`
          insert into parties (
            id, company_id, kind, name, gstin, state_code, phone, address, opening_paise
          ) values (
            ${crypto.randomUUID()}, ${id}, ${party.kind}, ${party.name}, ${party.gstin},
            ${party.stateCode}, ${party.phone}, ${party.address}, ${party.openingPaise}
          )
        `;
      }
    }
    return { id };
  });

export const joinCompany = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const existing = await scopeOf(context.userId);
    if (existing) throw new Error("HAVE_COMPANY");
    const code = str(data.code, 8).toUpperCase();
    const sql = await getSql();
    const rows = await sql<{ id: string }>`select id from companies where join_code = ${code} limit 1`;
    if (!rows[0]) throw new Error("BAD_CODE");
    await sql`
      insert into members (user_id, company_id, role, display_name)
      values (${context.userId}, ${rows[0].id}, 'sales', ${str(data.displayName, 60) || "Sales"})
    `;
    await bump(sql, rows[0].id);
    return { id: rows[0].id };
  });

export const updateCompany = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    allow(scope.role, []);
    const name = str(data.name, 80);
    if (name.length < 2) throw new Error("required");
    const country = countryOf(str(data.country, 2))?.code ?? scope.country ?? "US";
    const currency = currencyOf(str(data.currency, 3), countryOf(country)?.currency ?? scope.currency);
    const place = placeOf(country, data.stateCode, data.region || data.stateName);
    const sql = await getSql();
    await sql`
      update companies set
        name = ${name},
        legal_name = ${str(data.legalName, 120) || name},
        gstin = ${taxIdOf(data.gstin, country)},
        state_code = ${place.code},
        state_name = ${place.name},
        country_code = ${country},
        currency = ${currency},
        address = ${str(data.address, 200)},
        phone = ${str(data.phone, 20)},
        email = ${str(data.email, 80)},
        invoice_prefix = ${prefixOf(data.prefix)},
        sync_rev = sync_rev + 1
      where id = ${scope.companyId}
    `;
    return { ok: true as const };
  });

export const setMemberRole = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    allow(scope.role, []);
    const userId = str(data.userId, 80);
    const role = str(data.role, 20);
    if (!["owner", "billing", "warehouse", "sales"].includes(role)) throw new Error("FORBIDDEN");
    const sql = await getSql();
    const current = await sql<{ role: string }>`
      select role from members where user_id = ${userId} and company_id = ${scope.companyId}
    `;
    if (!current[0]) throw new Error("NOT_FOUND");
    if (current[0].role === "owner" && role !== "owner") {
      const owners = await sql<{ n: number }>`
        select count(*) as n from members where company_id = ${scope.companyId} and role = 'owner'
      `;
      if (num(owners[0]?.n) <= 1) throw new Error("LAST_OWNER");
    }
    await sql`
      update members set role = ${role} where user_id = ${userId} and company_id = ${scope.companyId}
    `;
    await bump(sql, scope.companyId);
    return { ok: true as const };
  });

export const getPulse = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const scope = await requireScope(context.userId);
    return { syncRev: scope.syncRev, today: businessToday() };
  });

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const scope = await requireScope(context.userId);
    const sql = await getSql();
    const today = businessToday();
    const start = monthStart(today);
    const [todayRow, monthRow, dueRow, lowRow, recent, series, low] = await Promise.all([
      sql<{ total: number; bills: number }>`
        select coalesce(sum(total_paise), 0) as total, count(*) as bills
        from invoices
        where company_id = ${scope.companyId} and kind = 'sale' and status = 'posted' and invoice_date = ${today}::date
      `,
      sql<{ total: number; bills: number }>`
        select coalesce(sum(total_paise), 0) as total, count(*) as bills
        from invoices
        where company_id = ${scope.companyId} and kind = 'sale' and status = 'posted'
          and invoice_date >= ${start}::date and invoice_date <= ${today}::date
      `,
      sql<{ due: number }>`
        select coalesce(sum(total_paise - paid_paise), 0) as due
        from invoices
        where company_id = ${scope.companyId} and kind = 'sale' and status = 'posted' and total_paise > paid_paise
      `,
      sql<{ n: number }>`
        select count(*) as n from products
        where company_id = ${scope.companyId} and active and stock_milli <= reorder_milli
      `,
      sql<HeadRow>`
        select id, number, kind, party_name, invoice_date, total_paise, paid_paise, status, intra
        from invoices
        where company_id = ${scope.companyId}
        order by created_at desc
        limit 8
      `,
      sql<{ day: string; total: number }>`
        select invoice_date as day, coalesce(sum(total_paise), 0) as total
        from invoices
        where company_id = ${scope.companyId} and kind = 'sale' and status = 'posted'
          and invoice_date >= (${today}::date - interval '6 days')
        group by invoice_date
        order by invoice_date
      `,
      sql<{ id: string; name: string; stock_milli: number; reorder_milli: number; unit: string }>`
        select id, name, stock_milli, reorder_milli, unit
        from products
        where company_id = ${scope.companyId} and active and stock_milli <= reorder_milli
        order by stock_milli asc
        limit 6
      `,
    ]);
    return {
      todayPaise: num(todayRow[0]?.total),
      todayBills: num(todayRow[0]?.bills),
      monthPaise: num(monthRow[0]?.total),
      monthBills: num(monthRow[0]?.bills),
      duePaise: num(dueRow[0]?.due),
      lowCount: num(lowRow[0]?.n),
      recent: recent.map(mapHead),
      series: series.map((row) => ({ day: String(row.day).slice(0, 10), totalPaise: num(row.total) })),
      low: low.map((row) => ({
        id: row.id,
        name: row.name,
        stockMilli: num(row.stock_milli),
        reorderMilli: num(row.reorder_milli),
        unit: row.unit,
      })),
    };
  });

type HeadRow = {
  id: string;
  number: string;
  kind: string;
  party_name: string;
  invoice_date: string;
  total_paise: number;
  paid_paise: number;
  status: string;
  intra: boolean;
};

function mapHead(row: HeadRow) {
  return {
    id: row.id,
    number: row.number,
    kind: row.kind,
    partyName: row.party_name,
    invoiceDate: String(row.invoice_date).slice(0, 10),
    totalPaise: num(row.total_paise),
    paidPaise: num(row.paid_paise),
    status: row.status,
    intra: Boolean(row.intra),
  };
}

export const listProducts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const scope = await requireScope(context.userId);
    const sql = await getSql();
    const rows = await sql<{
      id: string;
      sku: string;
      name: string;
      category: string;
      hsn: string;
      unit: string;
      mrp_paise: number;
      rate_paise: number;
      purchase_paise: number;
      gst_rate: number;
      stock_milli: number;
      reorder_milli: number;
      rack: string;
      active: boolean;
    }>`
      select id, sku, name, category, hsn, unit, mrp_paise, rate_paise, purchase_paise,
             gst_rate, stock_milli, reorder_milli, rack, active
      from products
      where company_id = ${scope.companyId}
      order by name
      limit 2000
    `;
    return rows.map((row) => ({
      id: row.id,
      sku: row.sku,
      name: row.name,
      category: row.category,
      hsn: row.hsn,
      unit: row.unit,
      mrpPaise: num(row.mrp_paise),
      ratePaise: num(row.rate_paise),
      purchasePaise: num(row.purchase_paise),
      gstRate: num(row.gst_rate),
      stockMilli: num(row.stock_milli),
      reorderMilli: num(row.reorder_milli),
      rack: row.rack,
      active: Boolean(row.active),
    }));
  });

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    allow(scope.role, ["warehouse"]);
    const name = str(data.name, 120);
    if (name.length < 2) throw new Error("required");
    const sku = (str(data.sku, 32) || `SKU${Date.now().toString().slice(-6)}`).toUpperCase();
    const gst = int(data.gstRate, 0, 28, 18);
    if (!GST_RATES.includes(gst as GstRate)) throw new Error("required");
    const sql = await getSql();
    const id = str(data.id, 80) || crypto.randomUUID();
    const clash = await sql<{ id: string }>`
      select id from products where company_id = ${scope.companyId} and sku = ${sku} and id <> ${id} limit 1
    `;
    if (clash[0]) throw new Error("SKU_TAKEN");
    const existing = await sql`select id from products where id = ${id} and company_id = ${scope.companyId}`;
    const values = {
      category: str(data.category, 40),
      hsn: str(data.hsn, 12),
      unit: str(data.unit, 8) || "PCS",
      mrp: int(data.mrpPaise, 0, 100_000_000),
      rate: int(data.ratePaise, 0, 100_000_000),
      purchase: int(data.purchasePaise, 0, 100_000_000),
      stock: int(data.stockMilli, -100_000_000, 100_000_000),
      reorder: int(data.reorderMilli, 0, 100_000_000),
      rack: str(data.rack, 20),
    };
    if (existing[0]) {
      await sql`
        update products set
          sku = ${sku}, name = ${name}, category = ${values.category}, hsn = ${values.hsn},
          unit = ${values.unit}, mrp_paise = ${values.mrp}, rate_paise = ${values.rate},
          purchase_paise = ${values.purchase}, gst_rate = ${gst}, reorder_milli = ${values.reorder},
          rack = ${values.rack}, updated_at = now()
        where id = ${id} and company_id = ${scope.companyId}
      `;
    } else {
      await sql`
        insert into products (
          id, company_id, sku, name, category, hsn, unit, mrp_paise, rate_paise,
          purchase_paise, gst_rate, stock_milli, reorder_milli, rack
        ) values (
          ${id}, ${scope.companyId}, ${sku}, ${name}, ${values.category}, ${values.hsn}, ${values.unit},
          ${values.mrp}, ${values.rate}, ${values.purchase}, ${gst}, ${values.stock}, ${values.reorder}, ${values.rack}
        )
      `;
    }
    await bump(sql, scope.companyId);
    return { id };
  });

export const setProductActive = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    allow(scope.role, ["warehouse"]);
    const sql = await getSql();
    const id = str(data.id, 80);
    await sql`
      update products set active = ${Boolean(data.active)}, updated_at = now()
      where id = ${id} and company_id = ${scope.companyId}
    `;
    await bump(sql, scope.companyId);
    return { ok: true as const };
  });

export const adjustStock = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    allow(scope.role, ["warehouse"]);
    const delta = int(data.qtyMilli, -100_000_000, 100_000_000);
    if (!delta) throw new Error("BAD_QTY");
    const reason = str(data.reason, 120);
    if (reason.length < 2) throw new Error("required");
    const id = str(data.productId, 80);
    const sql = await getSql();
    const updated = await sql<{ id: string }>`
      update products set stock_milli = stock_milli + ${delta}, updated_at = now()
      where id = ${id} and company_id = ${scope.companyId}
      returning id
    `;
    if (!updated[0]) throw new Error("NOT_FOUND");
    await sql`
      insert into stock_moves (id, company_id, product_id, qty_milli, reason, created_by)
      values (${crypto.randomUUID()}, ${scope.companyId}, ${id}, ${delta}, ${reason}, ${context.userId})
    `;
    await bump(sql, scope.companyId);
    return { ok: true as const };
  });

export const listParties = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const scope = await requireScope(context.userId);
    const sql = await getSql();
    const rows = await sql<{
      id: string;
      kind: string;
      name: string;
      gstin: string;
      state_code: string;
      phone: string;
      address: string;
      opening_paise: number;
      active: boolean;
      sale_due: number;
      pur_due: number;
    }>`
      select p.id, p.kind, p.name, p.gstin, p.state_code, p.phone, p.address, p.opening_paise, p.active,
        coalesce(s.sale_due, 0) as sale_due,
        coalesce(s.pur_due, 0) as pur_due
      from parties p
      left join (
        select party_id,
          sum(case when kind = 'sale' and status = 'posted' then total_paise - paid_paise else 0 end) as sale_due,
          sum(case when kind = 'purchase' and status = 'posted' then total_paise - paid_paise else 0 end) as pur_due
        from invoices
        where company_id = ${scope.companyId} and party_id is not null
        group by party_id
      ) s on s.party_id = p.id
      where p.company_id = ${scope.companyId}
      order by p.name
    `;
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind === "supplier" ? ("supplier" as const) : ("customer" as const),
      name: row.name,
      gstin: row.gstin,
      stateCode: row.state_code,
      phone: row.phone,
      address: row.address,
      openingPaise: num(row.opening_paise),
      active: Boolean(row.active),
      balancePaise: num(row.opening_paise) + num(row.sale_due) - num(row.pur_due),
    }));
  });

export const saveParty = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    allow(scope.role, ["billing", "sales"]);
    const name = str(data.name, 120);
    if (name.length < 2) throw new Error("required");
    const kind = data.kind === "supplier" ? "supplier" : "customer";
    const sql = await getSql();
    const id = str(data.id, 80) || crypto.randomUUID();
    const existing = await sql`select id from parties where id = ${id} and company_id = ${scope.companyId}`;
    const gstin = taxIdOf(data.gstin, scope.country);
    const stateCode = str(data.stateCode, 40);
    const phone = str(data.phone, 20);
    const address = str(data.address, 200);
    const opening = int(data.openingPaise, -100_000_000_00, 100_000_000_00);
    if (existing[0]) {
      await sql`
        update parties set
          kind = ${kind}, name = ${name}, gstin = ${gstin}, state_code = ${stateCode},
          phone = ${phone}, address = ${address}, opening_paise = ${opening}
        where id = ${id} and company_id = ${scope.companyId}
      `;
    } else {
      await sql`
        insert into parties (id, company_id, kind, name, gstin, state_code, phone, address, opening_paise)
        values (${id}, ${scope.companyId}, ${kind}, ${name}, ${gstin}, ${stateCode}, ${phone}, ${address}, ${opening})
      `;
    }
    await bump(sql, scope.companyId);
    return { id };
  });

export const listInvoices = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    const kind = data.kind === "sale" || data.kind === "purchase" ? data.kind : "all";
    const sql = await getSql();
    const rows =
      kind === "all"
        ? await sql<HeadRow>`
            select id, number, kind, party_name, invoice_date, total_paise, paid_paise, status, intra
            from invoices where company_id = ${scope.companyId}
            order by invoice_date desc, created_at desc limit 200
          `
        : await sql<HeadRow>`
            select id, number, kind, party_name, invoice_date, total_paise, paid_paise, status, intra
            from invoices where company_id = ${scope.companyId} and kind = ${kind}
            order by invoice_date desc, created_at desc limit 200
          `;
    return rows.map(mapHead);
  });

export const getInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    return loadInvoice(scope.companyId, str(data.id, 80));
  });

async function loadInvoice(companyId: string, id: string) {
  const sql = await getSql();
  const rows = await sql<{
    id: string;
    number: string;
    kind: string;
    party_id: string | null;
    party_name: string;
    party_gstin: string;
    party_state: string;
    intra: boolean;
    status: string;
    invoice_date: string;
    notes: string;
    subtotal_paise: number;
    discount_paise: number;
    cgst_paise: number;
    sgst_paise: number;
    igst_paise: number;
    round_paise: number;
    total_paise: number;
    paid_paise: number;
  }>`
    select id, number, kind, party_id, party_name, party_gstin, party_state, intra, status,
           invoice_date, notes, subtotal_paise, discount_paise, cgst_paise, sgst_paise,
           igst_paise, round_paise, total_paise, paid_paise
    from invoices where id = ${id} and company_id = ${companyId}
  `;
  const row = rows[0];
  if (!row) throw new Error("NOT_FOUND");
  const lines = await sql<{
    id: string;
    product_id: string | null;
    name: string;
    hsn: string;
    unit: string;
    qty_milli: number;
    rate_paise: number;
    discount_bps: number;
    gst_rate: number;
    taxable_paise: number;
    cgst_paise: number;
    sgst_paise: number;
    igst_paise: number;
  }>`
    select id, product_id, name, hsn, unit, qty_milli, rate_paise, discount_bps, gst_rate,
           taxable_paise, cgst_paise, sgst_paise, igst_paise
    from invoice_lines where invoice_id = ${id} and company_id = ${companyId}
    order by name
  `;
  return {
    id: row.id,
    number: row.number,
    kind: row.kind === "purchase" ? ("purchase" as const) : ("sale" as const),
    partyId: row.party_id,
    partyName: row.party_name,
    partyGstin: row.party_gstin,
    partyState: row.party_state,
    intra: Boolean(row.intra),
    status: row.status,
    invoiceDate: String(row.invoice_date).slice(0, 10),
    notes: row.notes,
    subtotalPaise: num(row.subtotal_paise),
    discountPaise: num(row.discount_paise),
    cgstPaise: num(row.cgst_paise),
    sgstPaise: num(row.sgst_paise),
    igstPaise: num(row.igst_paise),
    roundPaise: num(row.round_paise),
    totalPaise: num(row.total_paise),
    paidPaise: num(row.paid_paise),
    lines: lines.map((line) => ({
      id: line.id,
      productId: line.product_id,
      name: line.name,
      hsn: line.hsn,
      unit: line.unit,
      qtyMilli: num(line.qty_milli),
      ratePaise: num(line.rate_paise),
      discountBps: num(line.discount_bps),
      gstRate: num(line.gst_rate),
      taxablePaise: num(line.taxable_paise),
      cgstPaise: num(line.cgst_paise),
      sgstPaise: num(line.sgst_paise),
      igstPaise: num(line.igst_paise),
    })),
  };
}

export const postInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    const kind = data.kind === "purchase" ? "purchase" : "sale";
    allow(scope.role, kind === "purchase" ? ["warehouse", "billing"] : ["billing", "sales"]);
    const clientId = str(data.clientId, 80);
    if (!clientId) throw new Error("required");
    const rawLines = Array.isArray(data.lines) ? data.lines : [];
    if (!rawLines.length || rawLines.length > 80) throw new Error("NO_LINES");
    const lines: LineInput[] = rawLines.map((item) => {
      const line = asObj(item);
      const qtyMilli = int(line.qtyMilli, 1, 10_000_000);
      if (qtyMilli <= 0) throw new Error("BAD_QTY");
      const gstRate = int(line.gstRate, 0, 28, 0);
      return {
        productId: str(line.productId, 80) || null,
        name: str(line.name, 120) || "Item",
        hsn: str(line.hsn, 12),
        unit: str(line.unit, 8) || "PCS",
        qtyMilli,
        ratePaise: int(line.ratePaise, 0, 100_000_000),
        discountBps: int(line.discountBps, 0, 10000),
        gstRate: GST_RATES.includes(gstRate as GstRate) ? gstRate : 0,
      };
    });
    const invoiceDate = day(data.invoiceDate);
    let partyId = str(data.partyId, 80);
    let partyName = str(data.partyName, 120) || "Cash";
    let partyGstin = "";
    let partyState = scope.stateCode;
    const sql = await getSql();
    if (partyId) {
      const parties = await sql<{
        id: string;
        name: string;
        gstin: string;
        state_code: string;
      }>`
        select id, name, gstin, state_code from parties
        where id = ${partyId} and company_id = ${scope.companyId}
      `;
      if (!parties[0]) partyId = "";
      else {
        partyName = parties[0].name;
        partyGstin = parties[0].gstin;
        partyState = parties[0].state_code || scope.stateCode;
      }
    }
    const intra = !partyState || partyState === scope.stateCode;
    const totals = summarize(lines, intra);
    const receive = Math.min(totals.total, Math.max(0, int(data.receivePaise, 0, totals.total)));
    const existing = await sql<{ id: string }>`
      select id from invoices where company_id = ${scope.companyId} and client_id = ${clientId} limit 1
    `;
    if (existing[0]) {
      const invoice = await loadInvoice(scope.companyId, existing[0].id);
      return { id: invoice.id, number: invoice.number, duplicate: true as const };
    }
    const payload = {
      id: crypto.randomUUID(),
      companyId: scope.companyId,
      userId: context.userId,
      kind,
      fy: fiscalLabel(invoiceDate),
      partyId: partyId || "",
      partyName,
      partyGstin,
      partyState,
      intra,
      invoiceDate,
      notes: str(data.notes, 240),
      subtotal: totals.gross,
      discount: totals.discount,
      cgst: totals.cgst,
      sgst: totals.sgst,
      igst: totals.igst,
      round: totals.round,
      total: totals.total,
      paid: receive,
      payMode: ["cash", "upi", "neft", "cheque"].includes(str(data.payMode, 12))
        ? str(data.payMode, 12)
        : "cash",
      payId: crypto.randomUUID(),
      payClientId: `${clientId}:pay`,
      clientId,
      lines: lines.map((line, index) => {
        const calc = totals.lines[index];
        return {
          id: crypto.randomUUID(),
          moveId: crypto.randomUUID(),
          productId: line.productId ?? "",
          name: line.name,
          hsn: line.hsn,
          unit: line.unit,
          qtyMilli: line.qtyMilli,
          ratePaise: line.ratePaise,
          discountBps: line.discountBps,
          gstRate: line.gstRate,
          taxable: calc.taxable,
          cgst: calc.cgst,
          sgst: calc.sgst,
          igst: calc.igst,
        };
      }),
    };
    const inserted = await sql.query<{ id: string; number: string }>(POST_INVOICE_SQL, [
      JSON.stringify(payload),
    ]);
    return { id: inserted[0]?.id ?? payload.id, number: inserted[0]?.number ?? "", duplicate: false as const };
  });

export const cancelInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    allow(scope.role, ["billing"]);
    const id = str(data.id, 80);
    const sql = await getSql();
    const rows = await sql<{ status: string; paid_paise: number; kind: string }>`
      select status, paid_paise, kind from invoices where id = ${id} and company_id = ${scope.companyId}
    `;
    if (!rows[0] || rows[0].status !== "posted") throw new Error("NOT_FOUND");
    if (num(rows[0].paid_paise) > 0) throw new Error("PAID");
    const kind = rows[0].kind;
    await sql`
      update invoices set status = 'cancelled' where id = ${id} and company_id = ${scope.companyId}
    `;
    const lines = await sql<{ product_id: string | null; qty_milli: number }>`
      select product_id, qty_milli from invoice_lines where invoice_id = ${id} and product_id is not null
    `;
    for (const line of lines) {
      const delta = kind === "purchase" ? -num(line.qty_milli) : num(line.qty_milli);
      await sql`
        update products set stock_milli = stock_milli + ${delta}, updated_at = now()
        where id = ${line.product_id} and company_id = ${scope.companyId}
      `;
      await sql`
        insert into stock_moves (id, company_id, product_id, qty_milli, reason, ref_id, created_by)
        values (${crypto.randomUUID()}, ${scope.companyId}, ${line.product_id}, ${delta}, 'cancel', ${id}, ${context.userId})
      `;
    }
    await bump(sql, scope.companyId);
    return { ok: true as const };
  });

export const listPayments = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const scope = await requireScope(context.userId);
    const sql = await getSql();
    const rows = await sql<{
      id: string;
      party_id: string | null;
      invoice_id: string | null;
      amount_paise: number;
      mode: string;
      ref: string;
      note: string;
      paid_on: string;
      direction: string;
      party_name: string | null;
      number: string | null;
    }>`
      select pay.id, pay.party_id, pay.invoice_id, pay.amount_paise, pay.mode, pay.ref, pay.note,
             pay.paid_on, pay.direction, p.name as party_name, i.number
      from payments pay
      left join parties p on p.id = pay.party_id
      left join invoices i on i.id = pay.invoice_id
      where pay.company_id = ${scope.companyId}
      order by pay.paid_on desc, pay.created_at desc
      limit 200
    `;
    return rows.map((row) => ({
      id: row.id,
      partyId: row.party_id,
      partyName: row.party_name ?? "",
      invoiceId: row.invoice_id,
      invoiceNumber: row.number ?? "",
      amountPaise: num(row.amount_paise),
      mode: row.mode,
      ref: row.ref,
      note: row.note,
      paidOn: String(row.paid_on).slice(0, 10),
      direction: row.direction,
    }));
  });

export const recordPayment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    allow(scope.role, ["billing"]);
    const clientId = str(data.clientId, 80) || crypto.randomUUID();
    const amount = int(data.amountPaise, 1, 100_000_000_00);
    if (amount <= 0) throw new Error("BAD_QTY");
    const sql = await getSql();
    const existing = await sql<{ id: string }>`
      select id from payments where company_id = ${scope.companyId} and client_id = ${clientId} limit 1
    `;
    if (existing[0]) return { id: existing[0].id, duplicate: true as const };
    let invoiceId = str(data.invoiceId, 80);
    let partyId = str(data.partyId, 80);
    let direction = "in";
    if (invoiceId) {
      const inv = await sql<{ party_id: string | null; total_paise: number; paid_paise: number; kind: string }>`
        select party_id, total_paise, paid_paise, kind from invoices
        where id = ${invoiceId} and company_id = ${scope.companyId} and status = 'posted'
      `;
      if (!inv[0]) throw new Error("NOT_FOUND");
      const left = num(inv[0].total_paise) - num(inv[0].paid_paise);
      if (amount > left) throw new Error("OVER_PAY");
      partyId = inv[0].party_id ?? partyId;
      direction = inv[0].kind === "purchase" ? "out" : "in";
      await sql`
        update invoices set paid_paise = paid_paise + ${amount}
        where id = ${invoiceId} and company_id = ${scope.companyId}
      `;
    }
    const id = crypto.randomUUID();
    await sql`
      insert into payments (
        id, company_id, party_id, invoice_id, amount_paise, mode, ref, note, paid_on, direction, created_by, client_id
      ) values (
        ${id}, ${scope.companyId}, ${partyId || null}, ${invoiceId || null}, ${amount},
        ${str(data.mode, 12) || "cash"}, ${str(data.ref, 40)}, ${str(data.note, 120)},
        ${day(data.paidOn)}::date, ${direction}, ${context.userId}, ${clientId}
      )
    `;
    await bump(sql, scope.companyId);
    return { id, duplicate: false as const };
  });

export const getReport = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => asObj(input))
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    const from = day(data.from);
    const to = day(data.to);
    const sql = await getSql();
    const [byRate, byHsn, heads, totals] = await Promise.all([
      sql<{ gst_rate: number; taxable: number; cgst: number; sgst: number; igst: number }>`
        select l.gst_rate,
               coalesce(sum(l.taxable_paise), 0) as taxable,
               coalesce(sum(l.cgst_paise), 0) as cgst,
               coalesce(sum(l.sgst_paise), 0) as sgst,
               coalesce(sum(l.igst_paise), 0) as igst
        from invoice_lines l
        join invoices i on i.id = l.invoice_id
        where i.company_id = ${scope.companyId} and i.kind = 'sale' and i.status = 'posted'
          and i.invoice_date >= ${from}::date and i.invoice_date <= ${to}::date
        group by l.gst_rate
        order by l.gst_rate
      `,
      sql<{ hsn: string; taxable: number; tax: number }>`
        select coalesce(nullif(l.hsn, ''), '-') as hsn,
               coalesce(sum(l.taxable_paise), 0) as taxable,
               coalesce(sum(l.cgst_paise + l.sgst_paise + l.igst_paise), 0) as tax
        from invoice_lines l
        join invoices i on i.id = l.invoice_id
        where i.company_id = ${scope.companyId} and i.kind = 'sale' and i.status = 'posted'
          and i.invoice_date >= ${from}::date and i.invoice_date <= ${to}::date
        group by 1
        order by 2 desc
        limit 40
      `,
      sql<HeadRow>`
        select id, number, kind, party_name, invoice_date, total_paise, paid_paise, status, intra
        from invoices
        where company_id = ${scope.companyId} and status = 'posted'
          and invoice_date >= ${from}::date and invoice_date <= ${to}::date
        order by invoice_date, number
        limit 300
      `,
      sql<{ kind: string; total: number }>`
        select kind, coalesce(sum(total_paise), 0) as total
        from invoices
        where company_id = ${scope.companyId} and status = 'posted'
          and invoice_date >= ${from}::date and invoice_date <= ${to}::date
        group by kind
      `,
    ]);
    return {
      from,
      to,
      byRate: byRate.map((row) => ({
        gstRate: num(row.gst_rate),
        taxable: num(row.taxable),
        cgst: num(row.cgst),
        sgst: num(row.sgst),
        igst: num(row.igst),
      })),
      byHsn: byHsn.map((row) => ({ hsn: row.hsn, taxable: num(row.taxable), tax: num(row.tax) })),
      invoices: heads.map(mapHead),
      salePaise: num(totals.find((row) => row.kind === "sale")?.total),
      purchasePaise: num(totals.find((row) => row.kind === "purchase")?.total),
    };
  });

export const askChitra = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const data = asObj(input);
    const raw = Array.isArray(data.messages) ? data.messages : [];
    const messages = raw.slice(-8).flatMap((item) => {
      const row = asObj(item);
      const role = row.role === "assistant" ? "assistant" : row.role === "user" ? "user" : "";
      const content = str(row.content, 800);
      if (!role || !content) return [];
      return [{ role, content }];
    });
    if (!messages.length || messages[messages.length - 1]?.role !== "user") throw new Error("required");
    return { messages };
  })
  .handler(async ({ data, context }) => {
    const scope = await requireScope(context.userId);
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) return { ok: false as const, error: "AI_OFF" };
    const sql = await getSql();
    const today = businessToday();
    const start = monthStart(today);
    const [todayRow, monthRow, dueRow, lowRows] = await Promise.all([
      sql<{ total: number; bills: number }>`
        select coalesce(sum(total_paise), 0) as total, count(*) as bills
        from invoices
        where company_id = ${scope.companyId} and kind = 'sale' and status = 'posted' and invoice_date = ${today}::date
      `,
      sql<{ total: number }>`
        select coalesce(sum(total_paise), 0) as total from invoices
        where company_id = ${scope.companyId} and kind = 'sale' and status = 'posted'
          and invoice_date >= ${start}::date and invoice_date <= ${today}::date
      `,
      sql<{ due: number }>`
        select coalesce(sum(total_paise - paid_paise), 0) as due from invoices
        where company_id = ${scope.companyId} and kind = 'sale' and status = 'posted' and total_paise > paid_paise
      `,
      sql<{ name: string; stock_milli: number; unit: string }>`
        select name, stock_milli, unit from products
        where company_id = ${scope.companyId} and active and stock_milli <= reorder_milli
        order by stock_milli asc limit 8
      `,
    ]);
    const low = lowRows.map((item) => `${item.name} (${num(item.stock_milli) / 1000} ${item.unit})`).join(", ");
    const system = [
      "You are Chitra, the desk assistant for SHAKTI FMCG, powered by Shiv Shakti.",
      "Help a wholesale FMCG distributor with GST billing, stock and collections.",
      "Reply in the same language the user writes in. Short plain sentences. No markdown tables.",
      "Use only the snapshot numbers. Never invent stock, tax or money figures.",
      "If the snapshot does not contain the answer, say so.",
      `Company: ${scope.name}, tax id ${scope.gstin || "unregistered"}, ${scope.country}, ${scope.currency}, place ${scope.stateName}.`,
      `Today sales paise ${num(todayRow[0]?.total)} across ${num(todayRow[0]?.bills)} bills. Month paise ${num(monthRow[0]?.total)}. Outstanding paise ${num(dueRow[0]?.due)}.`,
      `Low stock: ${low || "none"}.`,
      "Intra-state bills split GST into equal CGST and SGST. Inter-state bills use IGST. Rates in this firm are 0, 5, 12, 18 or 28.",
    ].join("\n");
    const response = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "grok-4.5",
        max_tokens: 400,
        temperature: 0.3,
        messages: [{ role: "system", content: system }, ...data.messages],
      }),
    });
    if (!response.ok) return { ok: false as const, error: "AI_BUSY" };
    const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const text = body.choices?.[0]?.message?.content?.trim() || "";
    if (!text) return { ok: false as const, error: "AI_BUSY" };
    return { ok: true as const, text };
  });
