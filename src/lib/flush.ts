import { messageOf } from "@/lib/domain";
import { isNetwork, readOutbox, writeOutbox, type OutboxItem } from "@/lib/offline";
import { adjustStock, postInvoice, recordPayment, saveParty, saveProduct } from "@/lib/shakti-api";

export async function flushOutbox() {
  const items = readOutbox();
  const keep: OutboxItem[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const data = (item.payload ?? {}) as Record<string, unknown>;
    try {
      if (item.kind === "invoice") await postInvoice({ data });
      else if (item.kind === "payment") await recordPayment({ data });
      else if (item.kind === "product") await saveProduct({ data });
      else if (item.kind === "party") await saveParty({ data });
      else await adjustStock({ data });
    } catch (error) {
      if (isNetwork(error)) {
        keep.push(...items.slice(index));
        break;
      }
      keep.push({ ...item, error: messageOf(error) });
    }
  }
  writeOutbox(keep);
  return keep.length;
}
