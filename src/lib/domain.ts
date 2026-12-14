export const GST_RATES = [0, 5, 12, 18, 28] as const;
export type GstRate = (typeof GST_RATES)[number];

export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const STATES: { code: string; name: string }[] = [
  ["01", "Jammu & Kashmir"],
  ["02", "Himachal Pradesh"],
  ["03", "Punjab"],
  ["04", "Chandigarh"],
  ["05", "Uttarakhand"],
  ["06", "Haryana"],
  ["07", "Delhi"],
  ["08", "Rajasthan"],
  ["09", "Uttar Pradesh"],
  ["10", "Bihar"],
  ["11", "Sikkim"],
  ["12", "Arunachal Pradesh"],
  ["13", "Nagaland"],
  ["14", "Manipur"],
  ["15", "Mizoram"],
  ["16", "Tripura"],
  ["17", "Meghalaya"],
  ["18", "Assam"],
  ["19", "West Bengal"],
  ["20", "Jharkhand"],
  ["21", "Odisha"],
  ["22", "Chhattisgarh"],
  ["23", "Madhya Pradesh"],
  ["24", "Gujarat"],
  ["26", "Dadra & Nagar Haveli and Daman & Diu"],
  ["27", "Maharashtra"],
  ["29", "Karnataka"],
  ["30", "Goa"],
  ["31", "Lakshadweep"],
  ["32", "Kerala"],
  ["33", "Tamil Nadu"],
  ["34", "Puducherry"],
  ["35", "Andaman & Nicobar"],
  ["36", "Telangana"],
  ["37", "Andhra Pradesh"],
  ["38", "Ladakh"],
].map(([code, name]) => ({ code, name }));

export function stateName(code: string): string {
  return STATES.find((s) => s.code === code)?.name ?? code;
}

export function businessToday(timeZone = "Asia/Kolkata"): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function fiscalLabel(isoDate: string): string {
  const [y, m] = isoDate.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${String(start).slice(2)}-${String((start + 1) % 100).padStart(2, "0")}`;
}

let activeCurrency = "INR";

export function setActiveCurrency(code: string) {
  const next = String(code || "INR").toUpperCase();
  if (/^[A-Z]{3}$/.test(next)) activeCurrency = next;
}

export function inr(paise: number): string {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency: activeCurrency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100);
}

export function inrPlain(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100);
}

export function qtyLabel(milli: number): string {
  const n = (milli || 0) / 1000;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

export function rupeesToPaise(value: string): number {
  const n = Number(String(value).replace(/,/g, ""));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function qtyToMilli(value: string): number {
  const n = Number(String(value).replace(/,/g, ""));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000);
}

export function isIntra(companyState: string, partyState: string): boolean {
  if (!partyState) return true;
  return partyState === companyState;
}

export type LineInput = {
  productId: string | null;
  name: string;
  hsn: string;
  unit: string;
  qtyMilli: number;
  ratePaise: number;
  discountBps: number;
  gstRate: number;
};

export type CalcLine = ReturnType<typeof calcLine>;

export function exclusiveRate(inclusivePaise: number, gstRate: number): number {
  const g = GST_RATES.includes(gstRate as GstRate) ? gstRate : 0;
  return Math.round((inclusivePaise * 100) / (100 + g));
}

export function calcLine(line: LineInput, intra: boolean) {
  const qtyMilli = Math.max(0, Math.round(line.qtyMilli));
  const ratePaise = Math.max(0, Math.round(line.ratePaise));
  const bps = Math.min(10000, Math.max(0, Math.round(line.discountBps)));
  const gst = GST_RATES.includes(line.gstRate as GstRate) ? line.gstRate : 0;
  const gross = Math.round((qtyMilli * ratePaise) / 1000);
  const discount = Math.round((gross * bps) / 10000);
  const taxable = gross - discount;
  const tax = Math.round((taxable * gst) / 100);
  const cgst = intra ? Math.floor(tax / 2) : 0;
  const sgst = intra ? tax - cgst : 0;
  const igst = intra ? 0 : tax;
  return {
    gross,
    discount,
    taxable,
    gst,
    cgst,
    sgst,
    igst,
    total: taxable + cgst + sgst + igst,
  };
}

export function summarize(lines: LineInput[], intra: boolean) {
  const calced = lines.map((line) => ({ line, ...calcLine(line, intra) }));
  const sum = (pick: (row: (typeof calced)[number]) => number) =>
    calced.reduce((acc, row) => acc + pick(row), 0);
  const gross = sum((r) => r.gross);
  const discount = sum((r) => r.discount);
  const taxable = sum((r) => r.taxable);
  const cgst = sum((r) => r.cgst);
  const sgst = sum((r) => r.sgst);
  const igst = sum((r) => r.igst);
  const raw = taxable + cgst + sgst + igst;
  const total = Math.round(raw / 100) * 100;
  return {
    lines: calced,
    gross,
    discount,
    taxable,
    cgst,
    sgst,
    igst,
    round: total - raw,
    total,
  };
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function under100(n: number): string {
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one ? `${TENS[ten]} ${ONES[one]}` : TENS[ten];
}

function under1000(n: number): string {
  if (n < 100) return under100(n);
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return rest ? `${ONES[h]} Hundred ${under100(rest)}` : `${ONES[h]} Hundred`;
}

function indianWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${under1000(crore)} Crore`);
  if (lakh) parts.push(`${under1000(lakh)} Lakh`);
  if (thousand) parts.push(`${under1000(thousand)} Thousand`);
  if (rest) parts.push(under1000(rest));
  return parts.join(" ");
}

function intlWords(n: number): string {
  if (n === 0) return "Zero";
  const scales = [
    [1_000_000_000, "Billion"],
    [1_000_000, "Million"],
    [1000, "Thousand"],
  ] as const;
  const parts: string[] = [];
  let rest = n;
  for (const [size, label] of scales) {
    const chunk = Math.floor(rest / size);
    if (chunk) {
      parts.push(`${under1000(chunk)} ${label}`);
      rest %= size;
    }
  }
  if (rest) parts.push(under1000(rest));
  return parts.join(" ");
}

export function amountInWords(paise: number, currency = activeCurrency): string {
  const sign = paise < 0 ? "Minus " : "";
  const abs = Math.abs(Math.round(paise));
  const major = Math.floor(abs / 100);
  const minor = abs % 100;
  if (currency === "INR") {
    const rs = indianWords(major);
    if (!minor) return `${sign}Rupees ${rs} Only`;
    return `${sign}Rupees ${rs} and ${indianWords(minor)} Paise Only`;
  }
  const words = intlWords(major);
  if (!minor) return `${sign}${currency} ${words} Only`;
  return `${sign}${currency} ${words} and ${minor}/100 Only`;
}

export function formatInDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}-${m}-${y}`;
}

export function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object" && error && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error ?? "");
}
