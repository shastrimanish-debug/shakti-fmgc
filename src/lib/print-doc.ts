export type PrintLine = {
  name: string;
  hsn: string;
  qty: string;
  unit: string;
  rate: string;
  disc: string;
  gst: number;
  taxable: string;
  amount: string;
};

export type PrintDoc = {
  firm: string;
  legal: string;
  gstin: string;
  address: string;
  phone: string;
  stateName: string;
  stateCode: string;
  number: string;
  date: string;
  kind: "sale" | "purchase";
  partyName: string;
  partyGstin: string;
  partyState: string;
  intra: boolean;
  lines: PrintLine[];
  taxable: string;
  cgst: string;
  sgst: string;
  igst: string;
  round: string;
  total: string;
  words: string;
  notes: string;
};
