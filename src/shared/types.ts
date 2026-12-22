export const SIZES = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL"] as const;
export type SizeCode = (typeof SIZES)[number];

export const VARIANT_PRESETS = ["Jersey", "Sleeves", "Hoodie"] as const;

export const COMMON_AREAS = [
  "Cebu",
  "Inab",
  "Tagb",
  "Sagbayan",
  "Loon",
  "Cortes",
  "Tubigon",
] as const;

export interface DesignPalette {
  bg: string;
  fg: string;
  accent: string;
  accentFg: string;
}

export interface Design {
  id: string;
  name: string;
  slug: string;
  note: string;
  palette: DesignPalette;
  isCustom?: boolean;
  createdAt: string;
}

export type BatchStatus = "active" | "archived";

export interface Batch {
  id: string;
  designId: string;
  number: number;
  name: string;
  status: BatchStatus;
  note?: string;
  createdAt: string;
}

export interface Order {
  id: string;
  designId: string;
  batchId: string;
  customerName: string;
  size: SizeCode;
  qty: number;
  variant: string; // e.g. "Jersey" (default), "Sleeves", "Hoodie", or custom note like "Free"
  area: string;
  paid: boolean;
  paymentNote: string;
  naabot: boolean;
  claimed: boolean;
  sentToBossAt: string | null;
  dispatchId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MessengerScope = "current-batch" | "selected-designs" | "all-unsent";
export type MessengerFormat = "compact" | "detailed";

export interface DispatchRecord {
  id: string;
  createdAt: string;
  scopeLabel: string;
  format: MessengerFormat;
  unsentOnly: boolean;
  designIds: string[];
  orderIds: string[];
  totalPieces: number;
  text: string;
}

export interface PricingConfig {
  basePrice: number;  // Cost remitted to boss per piece (default ₱400)
  commission: number; // Your markup/commission per piece (default ₱50)
}

export const DEFAULT_PRICING: PricingConfig = {
  basePrice: 400,
  commission: 50,
};

export interface OrderDeskDB {
  schemaVersion: 1;
  pricing: PricingConfig;
  designs: Design[];
  batches: Batch[];
  orders: Order[];
  dispatches: DispatchRecord[];
}

export interface OrderInput {
  designId: string;
  batchId: string;
  customerName: string;
  size: SizeCode;
  qty: number;
  variant: string;
  area: string;
  paid: boolean;
  paymentNote: string;
  naabot: boolean;
  claimed: boolean;
}

export const SIGNATURE_DESIGNS: Omit<Design, "createdAt">[] = [
  {
    id: "des-reverse-thorns-and-roses",
    name: "Reverse Thorns and Roses",
    slug: "reverse-thorns-and-roses",
    note: "Pre-order open · Signature dark drop",
    palette: { bg: "#0A0A0A", fg: "#F2F2F2", accent: "#FF3B3B", accentFg: "#0A0A0A" },
  },
  {
    id: "des-thorns-and-roses",
    name: "Thorns and Roses",
    slug: "thorns-and-roses",
    note: "Limited restocks",
    palette: { bg: "#EFEFF2", fg: "#17090A", accent: "#A3121F", accentFg: "#FFFFFF" },
  },
  {
    id: "des-arctic-bloom",
    name: "Arctic Bloom",
    slug: "arctic-bloom",
    note: "Signature frost edition",
    palette: { bg: "#0B0F1A", fg: "#F1F3FA", accent: "#7C93FF", accentFg: "#0B0F1A" },
  },
  {
    id: "des-venom-red",
    name: "Venom Red",
    slug: "venom-red",
    note: "Sold out first drop",
    palette: { bg: "#05122C", fg: "#F3F4F8", accent: "#FF5A66", accentFg: "#12050A" },
  },
  {
    id: "des-snowflakes",
    name: "Snowflakes",
    slug: "snowflakes",
    note: "Winter arc",
    palette: { bg: "#EEF3FF", fg: "#0E1E45", accent: "#1F56B0", accentFg: "#FFFFFF" },
  },
  {
    id: "des-phantom-black",
    name: "Phantom Black",
    slug: "phantom-black",
    note: "GAD Essentials",
    palette: { bg: "#070909", fg: "#F2F2F2", accent: "#C9D4D4", accentFg: "#070909" },
  },
  {
    id: "des-celestial-white",
    name: "Celestial White",
    slug: "celestial-white",
    note: "GAD Essentials",
    palette: { bg: "#F4F6F7", fg: "#111111", accent: "#34505C", accentFg: "#FFFFFF" },
  },
  {
    id: "des-amber-ignite",
    name: "Amber Ignite",
    slug: "amber-ignite",
    note: "Black & gold · Pre-order open",
    palette: { bg: "#0C0B06", fg: "#F6EEDD", accent: "#E2A738", accentFg: "#0C0B06" },
  },
];

export interface GadDeskBridge {
  getAppInfo: () => Promise<{ version: string; dataPath: string; platform: string }>;
  loadDB: () => Promise<OrderDeskDB>;
  saveDB: (db: OrderDeskDB) => Promise<{ ok: boolean; savedAt: string }>;
  copyText: (text: string) => Promise<boolean>;
  exportFile: (opts: {
    defaultName: string;
    content: string;
    filters: { name: string; extensions: string[] }[];
  }) => Promise<{ canceled: boolean; filePath?: string }>;
  openFile: (opts: {
    filters: { name: string; extensions: string[] }[];
  }) => Promise<{ canceled: boolean; filePath?: string; content?: string }>;
}

declare global {
  interface Window {
    gadDesk?: GadDeskBridge;
  }
}
