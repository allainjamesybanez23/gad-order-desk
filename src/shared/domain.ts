import {
  Batch,
  DEFAULT_PRICING,
  Design,
  DispatchRecord,
  MessengerFormat,
  MessengerScope,
  Order,
  OrderDeskDB,
  OrderInput,
  PricingConfig,
  SIGNATURE_DESIGNS,
  SIZES,
  SizeCode,
} from "./types";

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "custom-design"
  );
}

/** Pick dark or light text over a hex color using WCAG relative luminance. */
export function contrastForeground(hex: string): string {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#0A0A0A";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.55 ? "#0A0A0A" : "#FFFFFF";
}

export function isLightHex(hex: string): boolean {
  return contrastForeground(hex) === "#0A0A0A";
}

export function createSeedDB(now = new Date().toISOString()): OrderDeskDB {
  const designs: Design[] = SIGNATURE_DESIGNS.map((d) => ({
    ...d,
    createdAt: now,
  }));
  const batches: Batch[] = designs.map((d) => ({
    id: `bat-${d.slug}-1`,
    designId: d.id,
    number: 1,
    name: "Batch 1",
    status: "active",
    createdAt: now,
  }));
  return {
    schemaVersion: 1,
    pricing: { ...DEFAULT_PRICING },
    designs,
    batches,
    orders: [],
    dispatches: [],
  };
}

export function normalizePricing(raw: unknown): PricingConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PRICING };
  const p = raw as Partial<PricingConfig>;
  const basePrice = Number(p.basePrice);
  const commission = Number(p.commission);
  return {
    basePrice: Number.isFinite(basePrice) && basePrice >= 0 ? Math.round(basePrice) : DEFAULT_PRICING.basePrice,
    commission: Number.isFinite(commission) && commission >= 0 ? Math.round(commission) : DEFAULT_PRICING.commission,
  };
}

/** Ensure any loaded or imported DB has valid arrays and all 8 signature designs present. */
export function normalizeDB(raw: unknown): OrderDeskDB {
  const seed = createSeedDB();
  if (!raw || typeof raw !== "object") return seed;
  const obj = raw as Partial<OrderDeskDB>;
  const existingDesigns = Array.isArray(obj.designs) ? obj.designs : [];
  const designById = new Map<string, Design>();

  // Keep signature designs in canonical order first, preserving any saved edits
  for (const sig of seed.designs) {
    const found = existingDesigns.find((d) => d.id === sig.id || d.slug === sig.slug);
    designById.set(sig.id, found ? { ...sig, ...found, palette: { ...sig.palette, ...found.palette } } : sig);
  }
  for (const d of existingDesigns) {
    if (d && d.id && !designById.has(d.id)) {
      designById.set(d.id, d);
    }
  }
  const designs = Array.from(designById.values());

  const rawBatches = Array.isArray(obj.batches) ? obj.batches : [];
  const batches: Batch[] = [...rawBatches];
  for (const d of designs) {
    if (!batches.some((b) => b.designId === d.id)) {
      batches.push({
        id: `bat-${d.slug}-1`,
        designId: d.id,
        number: 1,
        name: "Batch 1",
        status: "active",
        createdAt: d.createdAt || new Date().toISOString(),
      });
    }
  }

  const orders: Order[] = Array.isArray(obj.orders)
    ? obj.orders
        .filter((o): o is Order => Boolean(o && o.id && o.customerName && o.designId && o.batchId))
        .map((o) => ({
          ...o,
          size: normalizeSize(o.size) ?? "M",
          qty: Math.max(1, Math.round(Number(o.qty) || 1)),
          variant: (o.variant || "Jersey").trim() || "Jersey",
          area: (o.area || "").trim(),
          paid: Boolean(o.paid),
          paymentNote: (o.paymentNote || "").trim(),
          naabot: Boolean(o.naabot),
          claimed: Boolean(o.claimed),
          sentToBossAt: o.sentToBossAt || null,
          dispatchId: o.dispatchId || null,
        }))
    : [];

  const dispatches: DispatchRecord[] = Array.isArray(obj.dispatches) ? obj.dispatches : [];

  return {
    schemaVersion: 1,
    pricing: normalizePricing(obj.pricing),
    designs,
    batches,
    orders,
    dispatches,
  };
}

export function normalizeSize(input: string): SizeCode | null {
  const clean = String(input || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  const alias: Record<string, SizeCode> = {
    XXS: "XXS",
    "2XS": "XXS",
    XS: "XS",
    S: "S",
    SMALL: "S",
    M: "M",
    MED: "M",
    MEDIUM: "M",
    L: "L",
    LARGE: "L",
    XL: "XL",
    "1XL": "XL",
    "2XL": "2XL",
    XXL: "2XL",
    "3XL": "3XL",
    XXXL: "3XL",
  };
  return alias[clean] ?? null;
}

export function createOrderRecord(input: OrderInput, now = new Date().toISOString()): Order {
  const customerName = input.customerName.trim();
  if (!customerName) {
    throw new Error("Customer name is required.");
  }
  const qty = Math.max(1, Math.round(Number(input.qty) || 1));
  const variant = input.variant.trim() || "Jersey";
  return {
    id: makeId("ord"),
    designId: input.designId,
    batchId: input.batchId,
    customerName,
    size: input.size,
    qty,
    variant,
    area: input.area.trim(),
    paid: Boolean(input.paid),
    paymentNote: input.paymentNote.trim(),
    naabot: Boolean(input.naabot),
    claimed: Boolean(input.claimed),
    sentToBossAt: null,
    dispatchId: null,
    createdAt: now,
    updatedAt: now,
  };
}

export interface SizeBucket {
  size: SizeCode;
  pieces: number;
  nonDefaultVariants: Record<string, number>;
  orders: Order[];
}

export interface SlipSummary {
  totalPieces: number;
  orderCount: number;
  paidCount: number;
  unpaidCount: number;
  naabotCount: number;
  notArrivedCount: number;
  claimedCount: number;
  unclaimedCount: number;
  unsentCount: number;
  unsentPieces: number;
  bySize: SizeBucket[];
}

export function isDefaultVariant(variant: string): boolean {
  const v = variant.trim().toLowerCase();
  return v === "" || v === "jersey";
}

export function isFreeVariant(variant: string): boolean {
  return variant.trim().toLowerCase() === "free";
}

export function formatPeso(amount: number): string {
  return `₱${Math.round(amount).toLocaleString("en-US")}`;
}

export interface MoneySummary {
  billablePieces: number;
  freePieces: number;
  unitPrice: number;
  grossSales: number;
  bossRemit: number;
  commission: number;
  collectedGross: number;
  collectedBoss: number;
  collectedCommission: number;
  uncollectedGross: number;
  uncollectedCommission: number;
}

export function computeMoney(
  orders: Order[],
  pricing: PricingConfig = DEFAULT_PRICING
): MoneySummary {
  const base = Math.max(0, Number(pricing.basePrice) || 0);
  const comm = Math.max(0, Number(pricing.commission) || 0);
  const unitPrice = base + comm;

  let billablePieces = 0;
  let freePieces = 0;
  let paidBillablePieces = 0;

  for (const o of orders) {
    const qty = Math.max(1, Number(o.qty) || 1);
    if (isFreeVariant(o.variant)) {
      freePieces += qty;
      continue;
    }
    billablePieces += qty;
    if (o.paid) paidBillablePieces += qty;
  }

  const unpaidBillablePieces = billablePieces - paidBillablePieces;

  return {
    billablePieces,
    freePieces,
    unitPrice,
    grossSales: billablePieces * unitPrice,
    bossRemit: billablePieces * base,
    commission: billablePieces * comm,
    collectedGross: paidBillablePieces * unitPrice,
    collectedBoss: paidBillablePieces * base,
    collectedCommission: paidBillablePieces * comm,
    uncollectedGross: unpaidBillablePieces * unitPrice,
    uncollectedCommission: unpaidBillablePieces * comm,
  };
}

export function summarizeOrders(orders: Order[]): SlipSummary {
  const buckets = new Map<SizeCode, SizeBucket>();
  for (const s of SIZES) {
    buckets.set(s, { size: s, pieces: 0, nonDefaultVariants: {}, orders: [] });
  }

  let totalPieces = 0;
  let paidCount = 0;
  let naabotCount = 0;
  let claimedCount = 0;
  let unsentCount = 0;
  let unsentPieces = 0;

  for (const o of orders) {
    const qty = Math.max(1, Number(o.qty) || 1);
    totalPieces += qty;
    if (o.paid) paidCount += 1;
    if (o.naabot) naabotCount += 1;
    if (o.claimed) claimedCount += 1;
    if (!o.sentToBossAt) {
      unsentCount += 1;
      unsentPieces += qty;
    }

    const bucket = buckets.get(o.size)!;
    bucket.pieces += qty;
    bucket.orders.push(o);
    if (!isDefaultVariant(o.variant)) {
      const key = o.variant.trim();
      bucket.nonDefaultVariants[key] = (bucket.nonDefaultVariants[key] || 0) + qty;
    }
  }

  return {
    totalPieces,
    orderCount: orders.length,
    paidCount,
    unpaidCount: orders.length - paidCount,
    naabotCount,
    notArrivedCount: orders.length - naabotCount,
    claimedCount,
    unclaimedCount: orders.length - claimedCount,
    unsentCount,
    unsentPieces,
    bySize: SIZES.map((s) => buckets.get(s)!).filter((b) => b.pieces > 0),
  };
}

export function formatShortDate(date: Date = new Date()): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export interface MessengerOptions {
  scope: MessengerScope;
  format: MessengerFormat;
  unsentOnly: boolean;
  currentDesignId?: string;
  currentBatchId?: string;
  selectedDesignIds?: string[];
  date?: Date;
}

export interface MessengerResult {
  text: string;
  includedOrderIds: string[];
  includedDesignIds: string[];
  totalPieces: number;
  scopeLabel: string;
}

function formatSizeLine(bucket: SizeBucket): string {
  const variantParts = Object.entries(bucket.nonDefaultVariants).map(
    ([variant, count]) => `${count} ${variant}`
  );
  const suffix = variantParts.length > 0 ? ` (${variantParts.join(", ")})` : "";
  return `• ${bucket.size}: ${bucket.pieces}${suffix}`;
}

function formatCustomerEntry(order: Order): string {
  const tags: string[] = [];
  if (order.qty > 1) tags.push(`x${order.qty}`);
  if (!isDefaultVariant(order.variant)) tags.push(order.variant.trim());
  if (tags.length === 0) return order.customerName;
  return `${order.customerName} (${tags.join(", ")})`;
}

export function generateMessengerText(
  db: OrderDeskDB,
  opts: MessengerOptions
): MessengerResult {
  const designMap = new Map(db.designs.map((d) => [d.id, d]));
  const batchMap = new Map(db.batches.map((b) => [b.id, b]));
  const dateLabel = formatShortDate(opts.date ?? new Date());

  let scopedOrders: Order[] = [];
  let scopeLabel = "";

  if (opts.scope === "current-batch" && opts.currentDesignId && opts.currentBatchId) {
    const design = designMap.get(opts.currentDesignId);
    const batch = batchMap.get(opts.currentBatchId);
    scopedOrders = db.orders.filter(
      (o) => o.designId === opts.currentDesignId && o.batchId === opts.currentBatchId
    );
    scopeLabel = `${design?.name ?? "Design"} (${batch?.name ?? "Batch"})`;
  } else if (opts.scope === "selected-designs") {
    const set = new Set(opts.selectedDesignIds ?? []);
    const activeBatchIds = new Set(
      db.batches.filter((b) => b.status === "active").map((b) => b.id)
    );
    scopedOrders = db.orders.filter((o) => set.has(o.designId) && activeBatchIds.has(o.batchId));
    const names = db.designs.filter((d) => set.has(d.id)).map((d) => d.name);
    scopeLabel = names.length > 0 ? `Selected (${names.length} designs)` : "Selected Designs";
  } else {
    // all-unsent across all designs (active & any unsent orders)
    scopedOrders = db.orders.filter((o) => !o.sentToBossAt);
    scopeLabel = "All Unsent Orders";
  }

  const effectiveUnsentOnly = opts.scope === "all-unsent" ? true : opts.unsentOnly;
  const filtered = effectiveUnsentOnly
    ? scopedOrders.filter((o) => !o.sentToBossAt)
    : scopedOrders;

  if (filtered.length === 0) {
    return {
      text: `GAD ORDER SLIP — ${scopeLabel}\nDate: ${dateLabel}\n\nNo matching orders to send.`,
      includedOrderIds: [],
      includedDesignIds: [],
      totalPieces: 0,
      scopeLabel,
    };
  }

  // Group by designId + batchId preserving design order
  const designOrderIndex = new Map(db.designs.map((d, i) => [d.id, i]));
  const groups = new Map<string, { design: Design; batch: Batch; orders: Order[] }>();
  for (const order of filtered) {
    const design = designMap.get(order.designId);
    const batch = batchMap.get(order.batchId);
    if (!design || !batch) continue;
    const key = `${design.id}::${batch.id}`;
    if (!groups.has(key)) {
      groups.set(key, { design, batch, orders: [] });
    }
    groups.get(key)!.orders.push(order);
  }

  const sortedGroups = Array.from(groups.values()).sort((a, b) => {
    const da = designOrderIndex.get(a.design.id) ?? 999;
    const dbIdx = designOrderIndex.get(b.design.id) ?? 999;
    if (da !== dbIdx) return da - dbIdx;
    return a.batch.number - b.batch.number;
  });

  const sections: string[] = [];
  let grandTotal = 0;

  if (sortedGroups.length > 1) {
    sections.push(`GAD ORDER SLIP — ${scopeLabel.toUpperCase()}\nDate: ${dateLabel}`);
  }

  for (const group of sortedGroups) {
    const summary = summarizeOrders(group.orders);
    grandTotal += summary.totalPieces;
    const lines: string[] = [];

    if (sortedGroups.length === 1) {
      lines.push(`GAD ORDER SLIP — ${group.design.name} (${group.batch.name})`);
      lines.push(`Date: ${dateLabel}`);
    } else {
      lines.push(`${group.design.name.toUpperCase()} (${group.batch.name})`);
    }

    lines.push("SIZE BREAKDOWN:");
    for (const bucket of summary.bySize) {
      lines.push(formatSizeLine(bucket));
    }
    lines.push(`TOTAL: ${summary.totalPieces} pcs`);

    if (opts.format === "detailed") {
      lines.push("NAMES:");
      for (const bucket of summary.bySize) {
        const names = bucket.orders.map(formatCustomerEntry).join(", ");
        lines.push(`- ${bucket.size}: ${names}`);
      }
    }

    sections.push(lines.join("\n"));
  }

  if (sortedGroups.length > 1) {
    sections.push(`GRAND TOTAL: ${grandTotal} pcs`);
  }

  return {
    text: sections.join("\n\n"),
    includedOrderIds: filtered.map((o) => o.id),
    includedDesignIds: Array.from(new Set(filtered.map((o) => o.designId))),
    totalPieces: grandTotal,
    scopeLabel,
  };
}

export interface CustomerSummary {
  name: string;
  key: string;
  orderCount: number;
  totalPieces: number;
  unpaidCount: number;
  unclaimedCount: number;
  designs: string[];
  lastOrderAt: string;
}

export interface DesignStat {
  design: Design;
  totalPieces: number;
  orderCount: number;
  unsentPieces: number;
  money: MoneySummary;
  sizeCounts: Record<SizeCode, number>;
  batches: {
    batch: Batch;
    pieces: number;
    orderCount: number;
    paidCount: number;
    claimedCount: number;
    money: MoneySummary;
  }[];
}

export interface DashboardStats {
  allTimePieces: number;
  allTimeOrders: number;
  thisMonthPieces: number;
  thisMonthOrders: number;
  unpaidOrders: number;
  notArrivedOrders: number;
  unclaimedOrders: number;
  unsentOrders: number;
  unsentPieces: number;
  money: MoneySummary;
  thisMonthMoney: MoneySummary;
  overallSizes: Record<SizeCode, number>;
  perDesign: DesignStat[];
  topCustomers: CustomerSummary[];
}

export function emptySizeMap(): Record<SizeCode, number> {
  return { XXS: 0, XS: 0, S: 0, M: 0, L: 0, XL: 0, "2XL": 0, "3XL": 0 };
}

export function computeStats(db: OrderDeskDB, now: Date = new Date()): DashboardStats {
  const year = now.getFullYear();
  const month = now.getMonth();
  const overallSizes = emptySizeMap();

  let allTimePieces = 0;
  let thisMonthPieces = 0;
  let thisMonthOrders = 0;
  let unpaidOrders = 0;
  let notArrivedOrders = 0;
  let unclaimedOrders = 0;
  let unsentOrders = 0;
  let unsentPieces = 0;

  const designMap = new Map(db.designs.map((d) => [d.id, d]));
  const customerMap = new Map<string, CustomerSummary>();

  const pricing = normalizePricing(db.pricing);
  const thisMonthOrderList: Order[] = [];

  for (const o of db.orders) {
    const qty = Math.max(1, o.qty || 1);
    allTimePieces += qty;
    overallSizes[o.size] = (overallSizes[o.size] || 0) + qty;

    const d = new Date(o.createdAt);
    if (d.getFullYear() === year && d.getMonth() === month) {
      thisMonthOrders += 1;
      thisMonthPieces += qty;
      thisMonthOrderList.push(o);
    }

    if (!o.paid) unpaidOrders += 1;
    if (!o.naabot) notArrivedOrders += 1;
    if (!o.claimed) unclaimedOrders += 1;
    if (!o.sentToBossAt) {
      unsentOrders += 1;
      unsentPieces += qty;
    }

    const key = o.customerName.trim().toLowerCase();
    const designName = designMap.get(o.designId)?.name ?? "Unknown";
    const existing = customerMap.get(key);
    if (existing) {
      existing.orderCount += 1;
      existing.totalPieces += qty;
      if (!o.paid) existing.unpaidCount += 1;
      if (!o.claimed) existing.unclaimedCount += 1;
      if (!existing.designs.includes(designName)) existing.designs.push(designName);
      if (o.createdAt > existing.lastOrderAt) existing.lastOrderAt = o.createdAt;
    } else {
      customerMap.set(key, {
        name: o.customerName.trim(),
        key,
        orderCount: 1,
        totalPieces: qty,
        unpaidCount: o.paid ? 0 : 1,
        unclaimedCount: o.claimed ? 0 : 1,
        designs: [designName],
        lastOrderAt: o.createdAt,
      });
    }
  }

  const perDesign: DesignStat[] = db.designs
    .map((design) => {
      const dOrders = db.orders.filter((o) => o.designId === design.id);
      const sizeCounts = emptySizeMap();
      let totalPieces = 0;
      let unsent = 0;
      for (const o of dOrders) {
        const qty = Math.max(1, o.qty || 1);
        totalPieces += qty;
        sizeCounts[o.size] += qty;
        if (!o.sentToBossAt) unsent += qty;
      }

      const dBatches = db.batches
        .filter((b) => b.designId === design.id)
        .sort((a, b) => a.number - b.number)
        .map((batch) => {
          const bOrders = dOrders.filter((o) => o.batchId === batch.id);
          return {
            batch,
            pieces: bOrders.reduce((sum, o) => sum + Math.max(1, o.qty || 1), 0),
            orderCount: bOrders.length,
            paidCount: bOrders.filter((o) => o.paid).length,
            claimedCount: bOrders.filter((o) => o.claimed).length,
            money: computeMoney(bOrders, pricing),
          };
        });

      return {
        design,
        totalPieces,
        orderCount: dOrders.length,
        unsentPieces: unsent,
        money: computeMoney(dOrders, pricing),
        sizeCounts,
        batches: dBatches,
      };
    })
    .sort((a, b) => b.totalPieces - a.totalPieces);

  const topCustomers = Array.from(customerMap.values()).sort(
    (a, b) => b.totalPieces - a.totalPieces || b.orderCount - a.orderCount
  );

  return {
    allTimePieces,
    allTimeOrders: db.orders.length,
    thisMonthPieces,
    thisMonthOrders,
    unpaidOrders,
    notArrivedOrders,
    unclaimedOrders,
    unsentOrders,
    unsentPieces,
    money: computeMoney(db.orders, pricing),
    thisMonthMoney: computeMoney(thisMonthOrderList, pricing),
    overallSizes,
    perDesign,
    topCustomers,
  };
}

/** RFC-4180 CSV line parser handling quoted fields and escaped quotes. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== "")) rows.push(row);
  }
  return rows;
}

function parseBoolCell(raw: string): { flag: boolean; note: string } {
  const v = (raw || "").trim();
  if (!v) return { flag: false, note: "" };
  const lower = v.toLowerCase();
  if (["yes", "y", "true", "1", "paid", "done", "ok", "x", "✓", "✔", "naabot", "claimed"].includes(lower)) {
    return { flag: true, note: "" };
  }
  if (["no", "n", "false", "0", "-", "unpaid", "pending"].includes(lower)) {
    return { flag: false, note: "" };
  }
  // Treat partial amounts or payment notes (e.g. "500 down", "gcash") as paymentNote
  return { flag: false, note: v };
}

export interface CsvImportPreview {
  orders: Order[];
  skippedRows: number;
  warnings: string[];
}

export function parseCsvOrders(
  csvText: string,
  defaultDesignId: string,
  defaultBatchId: string,
  db: OrderDeskDB
): CsvImportPreview {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return { orders: [], skippedRows: 0, warnings: ["CSV needs a header row and at least one order row."] };
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ""));
  const col = (...candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const nameIdx = col("customername", "name", "customer", "buyer");
  const sizeIdx = col("size", "sz");
  const qtyIdx = col("qty", "quantity", "pcs", "count");
  const variantIdx = col("variant", "garment", "type", "item", "note");
  const areaIdx = col("area", "location", "place", "address");
  const paidIdx = col("paid", "payment", "pay");
  const payNoteIdx = col("paymentnote", "partial", "remarks");
  const naabotIdx = col("naabot", "arrived", "arrival");
  const claimedIdx = col("claimed", "claim", "released", "pickedup");
  const designIdx = col("design");

  if (nameIdx === -1) {
    return { orders: [], skippedRows: rows.length - 1, warnings: ["Missing required 'Name' column."] };
  }

  const orders: Order[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const customerName = (cells[nameIdx] || "").trim();
    if (!customerName) {
      skippedRows += 1;
      continue;
    }

    const rawSize = sizeIdx >= 0 ? cells[sizeIdx] || "M" : "M";
    const size = normalizeSize(rawSize);
    if (!size) {
      warnings.push(`Row ${r + 1} (${customerName}): unrecognized size "${rawSize}", defaulted to M.`);
    }

    let designId = defaultDesignId;
    let batchId = defaultBatchId;
    if (designIdx >= 0 && cells[designIdx]) {
      const target = cells[designIdx].trim().toLowerCase();
      const matchedDesign = db.designs.find(
        (d) => d.name.toLowerCase() === target || d.slug === target
      );
      if (matchedDesign) {
        designId = matchedDesign.id;
        const activeBatch =
          db.batches.find((b) => b.designId === matchedDesign.id && b.status === "active") ??
          db.batches.find((b) => b.designId === matchedDesign.id);
        if (activeBatch) batchId = activeBatch.id;
      }
    }

    const paidParsed = paidIdx >= 0 ? parseBoolCell(cells[paidIdx] || "") : { flag: false, note: "" };
    const extraPayNote = payNoteIdx >= 0 ? (cells[payNoteIdx] || "").trim() : "";
    const paymentNote = [paidParsed.note, extraPayNote].filter(Boolean).join(" · ");

    const naabotParsed = naabotIdx >= 0 ? parseBoolCell(cells[naabotIdx] || "") : { flag: false, note: "" };
    const claimedParsed = claimedIdx >= 0 ? parseBoolCell(cells[claimedIdx] || "") : { flag: false, note: "" };
    const qty = qtyIdx >= 0 ? Math.max(1, parseInt(cells[qtyIdx] || "1", 10) || 1) : 1;
    const variant = variantIdx >= 0 && cells[variantIdx] ? cells[variantIdx].trim() : "Jersey";
    const area = areaIdx >= 0 ? (cells[areaIdx] || "").trim() : "";

    orders.push(
      createOrderRecord({
        designId,
        batchId,
        customerName,
        size: size ?? "M",
        qty,
        variant,
        area,
        paid: paidParsed.flag,
        paymentNote,
        naabot: naabotParsed.flag,
        claimed: claimedParsed.flag,
      })
    );
  }

  return { orders, skippedRows, warnings };
}

function csvEscape(val: string | number | boolean): string {
  const s = String(val ?? "");
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportOrdersCsv(db: OrderDeskDB): string {
  const designMap = new Map(db.designs.map((d) => [d.id, d.name]));
  const batchMap = new Map(db.batches.map((b) => [b.id, b.name]));
  const headers = [
    "Design",
    "Batch",
    "Name",
    "Size",
    "Qty",
    "Variant",
    "Area",
    "Paid",
    "Payment Note",
    "Naabot",
    "Claimed",
    "Sent To Boss",
    "Created At",
  ];
  const lines = [headers.join(",")];
  for (const o of db.orders) {
    lines.push(
      [
        designMap.get(o.designId) ?? o.designId,
        batchMap.get(o.batchId) ?? o.batchId,
        o.customerName,
        o.size,
        o.qty,
        o.variant,
        o.area,
        o.paid ? "Yes" : "No",
        o.paymentNote,
        o.naabot ? "Yes" : "No",
        o.claimed ? "Yes" : "No",
        o.sentToBossAt ? o.sentToBossAt : "",
        o.createdAt,
      ]
        .map(csvEscape)
        .join(",")
    );
  }
  return lines.join("\r\n");
}
