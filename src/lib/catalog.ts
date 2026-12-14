export type SeedProduct = {
  sku: string;
  name: string;
  category: string;
  hsn: string;
  unit: string;
  mrpPaise: number;
  ratePaise: number;
  purchasePaise: number;
  gstRate: number;
  stockMilli: number;
  reorderMilli: number;
};

export const DEFAULT_CATEGORIES = [
  "Biscuits",
  "Noodles",
  "Soap",
  "Detergent",
  "Edible oil",
  "Atta & rice",
  "Grocery",
  "Spices",
  "Tea & coffee",
  "Beverages",
  "Dairy",
  "Snacks",
  "Personal care",
];

export const SEED_PRODUCTS: SeedProduct[] = [
  ["PG800", "Parle-G 800g", "Biscuits", "19053100", "PCS", 8000, 6800, 6400, 18, 240000, 40000],
  ["BM300", "Britannia Marie 300g", "Biscuits", "19053100", "PCS", 3500, 3000, 2750, 18, 180000, 30000],
  ["MG70", "Maggi Masala 70g", "Noodles", "19023010", "PCS", 1400, 1200, 1100, 18, 500000, 80000],
  ["SX1", "Surf Excel 1kg", "Detergent", "34025000", "PCS", 14000, 12200, 11400, 18, 90000, 20000],
  ["WH1", "Wheel Powder 1kg", "Detergent", "34025000", "PCS", 6800, 5800, 5300, 18, 40000, 15000],
  ["LB125", "Lifebuoy Soap 125g", "Soap", "34011190", "PCS", 3500, 2800, 2500, 18, 320000, 40000],
  ["LX100", "Lux Soap 100g", "Soap", "34011190", "PCS", 4000, 3200, 2900, 18, 15000, 24000],
  ["FS1", "Fortune Soyabean 1L", "Edible oil", "15079010", "PCS", 14500, 13200, 12600, 5, 80000, 20000],
  ["AA5", "Aashirvaad Atta 5kg", "Atta & rice", "11010000", "PCS", 28000, 25500, 24600, 5, 60000, 12000],
  ["IG5", "India Gate Basmati 5kg", "Atta & rice", "10063020", "PCS", 72000, 64000, 61000, 5, 24000, 8000],
  ["TS1", "Tata Salt 1kg", "Grocery", "25010010", "PCS", 2800, 2400, 2200, 0, 200000, 40000],
  ["MDH100", "MDH Deggi Mirch 100g", "Spices", "09042219", "PCS", 8500, 7200, 6800, 5, 48000, 12000],
  ["RL250", "Red Label Tea 250g", "Tea & coffee", "09023020", "PCS", 9500, 8200, 7800, 5, 70000, 15000],
  ["NC50", "Nescafe Classic 50g", "Tea & coffee", "21011120", "PCS", 18000, 15500, 14800, 18, 36000, 8000],
  ["CC750", "Coca-Cola 750ml", "Beverages", "22021010", "PCS", 4000, 3400, 3100, 28, 120000, 24000],
  ["AB100", "Amul Butter 100g", "Dairy", "04051000", "PCS", 6000, 5400, 5100, 12, 45000, 10000],
  ["HB200", "Haldiram Bhujia 200g", "Snacks", "21069099", "PCS", 5500, 4600, 4300, 12, 80000, 16000],
  ["CT200", "Colgate Strong Teeth 200g", "Personal care", "33061020", "PCS", 11500, 9800, 9200, 18, 64000, 12000],
  ["DT125", "Dettol Antiseptic 125ml", "Personal care", "38089400", "PCS", 7800, 6600, 6200, 18, 50000, 10000],
  ["VM300", "Vim Bar 300g", "Detergent", "34025000", "PCS", 2000, 1600, 1450, 18, 8000, 20000],
].map(([sku, name, category, hsn, unit, mrp, rate, purchase, gst, stock, reorder]) => ({
  sku: String(sku),
  name: String(name),
  category: String(category),
  hsn: String(hsn),
  unit: String(unit),
  mrpPaise: Number(mrp),
  ratePaise: Number(rate),
  purchasePaise: Number(purchase),
  gstRate: Number(gst),
  stockMilli: Number(stock),
  reorderMilli: Number(reorder),
}));

export const SEED_PARTIES: {
  kind: "customer" | "supplier";
  name: string;
  gstin: string;
  stateCode: string;
  phone: string;
  address: string;
  openingPaise: number;
}[] = [
  {
    kind: "customer",
    name: "Sharma Kirana",
    gstin: "09AAPFU0939F1ZV",
    stateCode: "09",
    phone: "9839001100",
    address: "Civil Lines, Kanpur",
    openingPaise: 1250000,
  },
  {
    kind: "customer",
    name: "Gupta General Store",
    gstin: "",
    stateCode: "09",
    phone: "9935002211",
    address: "Kidwai Nagar, Kanpur",
    openingPaise: 0,
  },
  {
    kind: "customer",
    name: "City Mart Retail",
    gstin: "27AABCU9603R1ZM",
    stateCode: "27",
    phone: "02240001122",
    address: "Andheri East, Mumbai",
    openingPaise: 0,
  },
  {
    kind: "supplier",
    name: "Parle Depot North",
    gstin: "09AADCP1234E1Z8",
    stateCode: "09",
    phone: "05122330011",
    address: "Panki, Kanpur",
    openingPaise: 0,
  },
  {
    kind: "supplier",
    name: "Adani Wilmar CFA",
    gstin: "24AABCA1234F1Z5",
    stateCode: "24",
    phone: "07940002233",
    address: "Ahmedabad",
    openingPaise: 4500000,
  },
];
