/** One statement so stock, bill number and payment commit together. */
export const POST_INVOICE_SQL = `
with body as (
  select $1::jsonb as j
),
rev as (
  update companies
  set sync_rev = sync_rev + 1,
      next_invoice = next_invoice + case when (select j->>'kind' from body) = 'sale' then 1 else 0 end,
      next_purchase = next_purchase + case when (select j->>'kind' from body) = 'purchase' then 1 else 0 end
  where id = (select j->>'companyId' from body)
  returning
    invoice_prefix as prefix,
    case
      when (select j->>'kind' from body) = 'purchase' then next_purchase - 1
      else next_invoice - 1
    end as n
),
ins as (
  insert into invoices (
    id, company_id, number, kind, party_id, party_name, party_gstin, party_state,
    intra, status, invoice_date, notes,
    subtotal_paise, discount_paise, cgst_paise, sgst_paise, igst_paise,
    round_paise, total_paise, paid_paise, created_by, client_id
  )
  select
    j->>'id',
    j->>'companyId',
    (
      select
        case when (select j->>'kind' from body) = 'purchase' then prefix || '-P' else prefix end
        || '/' || (select j->>'fy' from body)
        || '/' || lpad(n::text, 5, '0')
      from rev
    ),
    j->>'kind',
    nullif(j->>'partyId', ''),
    j->>'partyName',
    coalesce(j->>'partyGstin', ''),
    coalesce(j->>'partyState', ''),
    coalesce((j->>'intra')::boolean, true),
    'posted',
    (j->>'invoiceDate')::date,
    coalesce(j->>'notes', ''),
    (j->>'subtotal')::int,
    (j->>'discount')::int,
    (j->>'cgst')::int,
    (j->>'sgst')::int,
    (j->>'igst')::int,
    (j->>'round')::int,
    (j->>'total')::int,
    (j->>'paid')::int,
    j->>'userId',
    j->>'clientId'
  from body
  returning id
),
lines as (
  insert into invoice_lines (
    id, invoice_id, company_id, product_id, name, hsn, unit,
    qty_milli, rate_paise, discount_bps, gst_rate,
    taxable_paise, cgst_paise, sgst_paise, igst_paise
  )
  select
    line->>'id',
    (select id from ins),
    (select j->>'companyId' from body),
    nullif(line->>'productId', ''),
    line->>'name',
    coalesce(line->>'hsn', ''),
    coalesce(line->>'unit', 'PCS'),
    (line->>'qtyMilli')::int,
    (line->>'ratePaise')::int,
    (line->>'discountBps')::int,
    (line->>'gstRate')::int,
    (line->>'taxable')::int,
    (line->>'cgst')::int,
    (line->>'sgst')::int,
    (line->>'igst')::int
  from jsonb_array_elements((select j->'lines' from body)) as line
  returning product_id, qty_milli
),
stock as (
  update products p
  set
    stock_milli = p.stock_milli + case
      when (select j->>'kind' from body) = 'purchase' then s.qty
      else -s.qty
    end,
    updated_at = now()
  from (
    select product_id, sum(qty_milli)::int as qty
    from lines
    where product_id is not null and product_id <> ''
    group by product_id
  ) s
  where p.id = s.product_id
    and p.company_id = (select j->>'companyId' from body)
  returning p.id
),
moves as (
  insert into stock_moves (id, company_id, product_id, qty_milli, reason, ref_id, created_by)
  select
    line->>'moveId',
    (select j->>'companyId' from body),
    line->>'productId',
    case
      when (select j->>'kind' from body) = 'purchase' then (line->>'qtyMilli')::int
      else -(line->>'qtyMilli')::int
    end,
    case when (select j->>'kind' from body) = 'purchase' then 'purchase' else 'sale' end,
    (select id from ins),
    (select j->>'userId' from body)
  from jsonb_array_elements((select j->'lines' from body)) as line
  where nullif(line->>'productId', '') is not null
  returning id
),
pay as (
  insert into payments (
    id, company_id, party_id, invoice_id, amount_paise, mode, ref, note, paid_on, direction, created_by, client_id
  )
  select
    j->>'payId',
    j->>'companyId',
    nullif(j->>'partyId', ''),
    (select id from ins),
    (j->>'paid')::int,
    coalesce(j->>'payMode', 'cash'),
    '',
    '',
    (j->>'invoiceDate')::date,
    case when j->>'kind' = 'purchase' then 'out' else 'in' end,
    j->>'userId',
    j->>'payClientId'
  from body
  where (j->>'paid')::int > 0
  returning id
)
select
  (select id from ins) as id,
  (
    select
      case when (select j->>'kind' from body) = 'purchase' then prefix || '-P' else prefix end
      || '/' || (select j->>'fy' from body)
      || '/' || lpad(n::text, 5, '0')
    from rev
  ) as number
`;
