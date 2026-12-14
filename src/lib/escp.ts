import { type PrintDoc } from "@/lib/print-doc";

function clip(value: string, width: number): string {
  if (value.length <= width) return value;
  return value.slice(0, Math.max(0, width - 1)) + "…";
}

function pad(value: string, width: number, align: "left" | "right" = "left"): string {
  const text = clip(value, width);
  const gap = width - text.length;
  return align === "right" ? `${" ".repeat(gap)}${text}` : `${text}${" ".repeat(gap)}`;
}

function center(value: string, width: number): string {
  const text = clip(value, width);
  const left = Math.floor((width - text.length) / 2);
  return `${" ".repeat(left)}${text}${" ".repeat(width - text.length - left)}`;
}

function rule(width: number): string {
  return "-".repeat(width);
}

function lr(left: string, right: string, width: number): string {
  if (left.length + right.length >= width) return clip(`${left} ${right}`, width);
  return `${left}${" ".repeat(width - left.length - right.length)}${right}`;
}

export function layoutInvoice(doc: PrintDoc, cols: 80 | 136): string {
  return cols === 136 ? wide(doc) : narrow(doc);
}

function head(doc: PrintDoc, width: number): string[] {
  const title = doc.kind === "purchase" ? "PURCHASE BILL" : "TAX INVOICE";
  return [
    center(doc.legal || doc.firm, width),
    center(doc.firm, width),
    center(clip(doc.address || "", width), width),
    center(`GSTIN ${doc.gstin || "-"}  ${doc.stateName} (${doc.stateCode})`, width),
    center(doc.phone ? `Ph ${doc.phone}` : "SHAKTI FMCG", width),
    rule(width),
    center(title, width),
    lr(`No ${doc.number}`, `Date ${doc.date}`, width),
    lr(`To ${doc.partyName}`, doc.intra ? "Intra CGST+SGST" : "Inter IGST", width),
    lr(`GSTIN ${doc.partyGstin || "URP"}`, `State ${doc.partyState || "-"}`, width),
    rule(width),
  ];
}

function foot(doc: PrintDoc, width: number): string[] {
  return [
    rule(width),
    lr("Taxable", doc.taxable, width),
    ...(doc.intra
      ? [lr("CGST", doc.cgst, width), lr("SGST", doc.sgst, width)]
      : [lr("IGST", doc.igst, width)]),
    lr("Round off", doc.round, width),
    lr("TOTAL", doc.total, width),
    rule(width),
    clip(doc.words, width),
    clip(doc.notes || "", width),
    "This is a computer generated invoice.",
    center("SHAKTI FMCG  ·  Powered by Shiv Shakti", width),
  ].filter((line) => line !== "");
}

function narrow(doc: PrintDoc): string {
  const width = 80;
  const lines = [
    ...head(doc, width),
    `${pad("Item", 34)}${pad("Qty", 8, "right")} ${pad("Rate", 12, "right")} ${pad("Amount", 14, "right")}`,
  ];
  for (const line of doc.lines) {
    lines.push(
      `${pad(line.name, 34)}${pad(line.qty, 8, "right")} ${pad(line.rate, 12, "right")} ${pad(line.amount, 14, "right")}`,
    );
    lines.push(`  HSN ${pad(line.hsn || "-", 10)} GST ${String(line.gst).padStart(2, " ")}%  Disc ${line.disc}`);
  }
  lines.push(...foot(doc, width));
  return lines.join("\n");
}

function wide(doc: PrintDoc): string {
  const width = 136;
  const lines = [
    ...head(doc, width),
    [
      pad("Item", 36),
      pad("HSN", 10),
      pad("Qty", 8, "right"),
      pad("Rate", 12, "right"),
      pad("Disc", 8, "right"),
      pad("GST", 5, "right"),
      pad("Taxable", 14, "right"),
      pad("Amount", 14, "right"),
    ].join(" "),
  ];
  for (const line of doc.lines) {
    lines.push(
      [
        pad(line.name, 36),
        pad(line.hsn || "-", 10),
        pad(line.qty, 8, "right"),
        pad(line.rate, 12, "right"),
        pad(line.disc, 8, "right"),
        pad(String(line.gst), 5, "right"),
        pad(line.taxable, 14, "right"),
        pad(line.amount, 14, "right"),
      ].join(" "),
    );
  }
  lines.push(...foot(doc, width));
  return lines.join("\n");
}

export function toEscP(text: string, cols: 80 | 136): Uint8Array {
  const condensed = cols === 136 ? "\x0F" : "";
  const raw = `\x1B@${condensed}\x1B2${text.replace(/\n/g, "\r\n")}\r\n\r\n\x0C`;
  return new TextEncoder().encode(raw);
}

export function downloadPrn(filename: string, bytes: Uint8Array) {
  const blob = new Blob([bytes.slice()], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

type SerialPort = {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  writable: WritableStream<Uint8Array> | null;
};

export function serialAvailable(): boolean {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

export async function sendToDotMatrix(bytes: Uint8Array, baudRate = 9600) {
  const nav = navigator as Navigator & {
    serial?: { requestPort: () => Promise<SerialPort> };
  };
  if (!nav.serial) throw new Error("SERIAL");
  const port = await nav.serial.requestPort();
  await port.open({ baudRate });
  const writable = port.writable;
  if (!writable) throw new Error("SERIAL");
  const writer = writable.getWriter();
  await writer.write(bytes);
  writer.releaseLock();
  await port.close();
}
