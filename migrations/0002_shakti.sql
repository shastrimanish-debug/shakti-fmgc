create table if not exists companies (
  id text primary key,
  name text not null,
  legal_name text not null,
  gstin text not null default '',
  state_code text not null,
  state_name text not null,
  address text not null default '',
  phone text not null default '',
  email text not null default '',
  invoice_prefix text not null default 'SS',
  next_invoice integer not null default 1,
  next_purchase integer not null default 1,
  join_code text not null unique,
  sync_rev bigint not null default 1,
  created_by text not null,
  created_at timestamptz not null default now()
);

create table if not exists members (
  user_id text primary key,
  company_id text not null references companies (id),
  role text not null,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists members_company_idx on members (company_id);

create table if not exists products (
  id text primary key,
  company_id text not null references companies (id),
  sku text not null,
  name text not null,
  category text not null default '',
  hsn text not null default '',
  unit text not null default 'PCS',
  mrp_paise integer not null default 0,
  rate_paise integer not null default 0,
  purchase_paise integer not null default 0,
  gst_rate integer not null default 18,
  stock_milli integer not null default 0,
  reorder_milli integer not null default 0,
  rack text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create unique index if not exists products_sku_idx on products (company_id, sku);

create table if not exists parties (
  id text primary key,
  company_id text not null references companies (id),
  kind text not null,
  name text not null,
  gstin text not null default '',
  state_code text not null default '',
  phone text not null default '',
  address text not null default '',
  opening_paise integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists invoices (
  id text primary key,
  company_id text not null references companies (id),
  number text not null,
  kind text not null,
  party_id text,
  party_name text not null,
  party_gstin text not null default '',
  party_state text not null default '',
  intra boolean not null default true,
  status text not null default 'posted',
  invoice_date date not null,
  notes text not null default '',
  subtotal_paise integer not null default 0,
  discount_paise integer not null default 0,
  cgst_paise integer not null default 0,
  sgst_paise integer not null default 0,
  igst_paise integer not null default 0,
  round_paise integer not null default 0,
  total_paise integer not null default 0,
  paid_paise integer not null default 0,
  created_by text not null,
  client_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists invoices_number_idx on invoices (company_id, number);
create unique index if not exists invoices_client_idx on invoices (company_id, client_id) where client_id is not null;
create index if not exists invoices_date_idx on invoices (company_id, invoice_date desc);

create table if not exists invoice_lines (
  id text primary key,
  invoice_id text not null references invoices (id) on delete cascade,
  company_id text not null,
  product_id text,
  name text not null,
  hsn text not null default '',
  unit text not null default 'PCS',
  qty_milli integer not null,
  rate_paise integer not null,
  discount_bps integer not null default 0,
  gst_rate integer not null,
  taxable_paise integer not null,
  cgst_paise integer not null default 0,
  sgst_paise integer not null default 0,
  igst_paise integer not null default 0
);

create index if not exists invoice_lines_inv_idx on invoice_lines (invoice_id);

create table if not exists payments (
  id text primary key,
  company_id text not null references companies (id),
  party_id text,
  invoice_id text,
  amount_paise integer not null,
  mode text not null default 'cash',
  ref text not null default '',
  note text not null default '',
  paid_on date not null,
  direction text not null default 'in',
  created_by text not null,
  client_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists payments_client_idx on payments (company_id, client_id) where client_id is not null;
create index if not exists payments_company_idx on payments (company_id, paid_on desc);

create table if not exists stock_moves (
  id text primary key,
  company_id text not null,
  product_id text not null,
  qty_milli integer not null,
  reason text not null,
  ref_id text,
  created_by text not null,
  created_at timestamptz not null default now()
);

create index if not exists stock_moves_product_idx on stock_moves (product_id, created_at desc);
