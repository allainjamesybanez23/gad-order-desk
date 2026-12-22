import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import {
  computeMoney,
  computeStats,
  createOrderRecord,
  createSeedDB,
  exportOrdersCsv,
  generateMessengerText,
  normalizeDB,
  parseCsvOrders,
  summarizeOrders,
} from "../src/shared/domain";

const require = createRequire(import.meta.url);
const store = require("../electron/store.cjs");

test("seed DB contains all 8 GAD signature designs and active Batch 1", () => {
  const db = createSeedDB("2026-12-22T01:00:00.000Z");
  assert.equal(db.designs.length, 8);
  assert.equal(db.batches.length, 8);
  assert.equal(db.designs[0].name, "Reverse Thorns and Roses");
  assert.equal(db.designs[0].palette.accent, "#FF3B3B");
  assert.equal(db.designs[7].name, "Amber Ignite");
  assert.ok(db.batches.every((b) => b.name === "Batch 1" && b.status === "active"));
});

test("summarizeOrders & generateMessengerText produce clean Boss compact and detailed text", () => {
  const db = createSeedDB("2026-12-22T01:00:00.000Z");
  const rtr = db.designs[0];
  const rtrBatch = db.batches.find((b) => b.designId === rtr.id)!;

  const orders = [
    createOrderRecord({
      designId: rtr.id,
      batchId: rtrBatch.id,
      customerName: "Wewing",
      size: "S",
      qty: 1,
      variant: "Jersey",
      area: "Cebu",
      paid: true,
      paymentNote: "",
      naabot: false,
      claimed: false,
    }),
    createOrderRecord({
      designId: rtr.id,
      batchId: rtrBatch.id,
      customerName: "Lanzaderas",
      size: "S",
      qty: 1,
      variant: "Jersey",
      area: "Inab",
      paid: false,
      paymentNote: "500 down",
      naabot: false,
      claimed: false,
    }),
    createOrderRecord({
      designId: rtr.id,
      batchId: rtrBatch.id,
      customerName: "Louie",
      size: "M",
      qty: 3,
      variant: "Jersey",
      area: "Tagb",
      paid: true,
      paymentNote: "",
      naabot: true,
      claimed: false,
    }),
    createOrderRecord({
      designId: rtr.id,
      batchId: rtrBatch.id,
      customerName: "James",
      size: "M",
      qty: 1,
      variant: "Sleeves",
      area: "Cebu",
      paid: true,
      paymentNote: "",
      naabot: true,
      claimed: true,
    }),
  ];
  db.orders.push(...orders);

  const summary = summarizeOrders(db.orders);
  assert.equal(summary.totalPieces, 6);
  assert.equal(summary.paidCount, 3);
  assert.equal(summary.naabotCount, 2);
  assert.equal(summary.claimedCount, 1);

  const detailed = generateMessengerText(db, {
    scope: "current-batch",
    format: "detailed",
    unsentOnly: true,
    currentDesignId: rtr.id,
    currentBatchId: rtrBatch.id,
    date: new Date("2026-12-22T08:00:00"),
  });

  assert.equal(detailed.totalPieces, 6);
  assert.match(detailed.text, /GAD ORDER SLIP — Reverse Thorns and Roses \(Batch 1\)/);
  assert.match(detailed.text, /• S: 2/);
  assert.match(detailed.text, /• M: 4 \(1 Sleeves\)/);
  assert.match(detailed.text, /TOTAL: 6 pcs/);
  assert.match(detailed.text, /- S: Wewing, Lanzaderas/);
  assert.match(detailed.text, /- M: Louie \(x3\), James \(Sleeves\)/);

  // Mark first two as sent and confirm unsentOnly excludes them
  orders[0].sentToBossAt = "2026-12-22T09:00:00.000Z";
  orders[1].sentToBossAt = "2026-12-22T09:00:00.000Z";

  const compactUnsent = generateMessengerText(db, {
    scope: "current-batch",
    format: "compact",
    unsentOnly: true,
    currentDesignId: rtr.id,
    currentBatchId: rtrBatch.id,
    date: new Date("2026-12-22T08:00:00"),
  });
  assert.equal(compactUnsent.totalPieces, 4);
  assert.doesNotMatch(compactUnsent.text, /NAMES:/);
  assert.doesNotMatch(compactUnsent.text, /• S:/);
  assert.match(compactUnsent.text, /• M: 4 \(1 Sleeves\)/);
});

test("CSV import & export roundtrip handles Google Sheets columns and partial payment notes", () => {
  const db = createSeedDB("2026-12-22T01:00:00.000Z");
  const defaultDesign = db.designs[0];
  const defaultBatch = db.batches.find((b) => b.designId === defaultDesign.id)!;

  const csv = [
    "Name,Size,Qty,Variant,Area,Paid,Naabot,Claimed",
    "Wewing,S,1,Jersey,Cebu,Yes,Yes,No",
    "Mark,XXL,2,Hoodie,Tagb,500 down,No,No",
    "\"Cruz, Anna\",L,1,Free,Loon,✓,✓,✓",
  ].join("\n");

  const preview = parseCsvOrders(csv, defaultDesign.id, defaultBatch.id, db);
  assert.equal(preview.orders.length, 3);
  assert.equal(preview.orders[1].size, "2XL");
  assert.equal(preview.orders[1].paid, false);
  assert.equal(preview.orders[1].paymentNote, "500 down");
  assert.equal(preview.orders[2].customerName, "Cruz, Anna");
  assert.equal(preview.orders[2].claimed, true);

  db.orders.push(...preview.orders);
  const exported = exportOrdersCsv(db);
  assert.match(exported, /"Cruz, Anna"/);
  assert.match(exported, /Reverse Thorns and Roses/);
});

test("computeStats computes rankings, size distribution, and repeat customers", () => {
  const db = createSeedDB("2026-12-22T01:00:00.000Z");
  const d0 = db.designs[0];
  const b0 = db.batches.find((b) => b.designId === d0.id)!;
  const d2 = db.designs[2];
  const b2 = db.batches.find((b) => b.designId === d2.id)!;

  db.orders.push(
    createOrderRecord(
      {
        designId: d0.id,
        batchId: b0.id,
        customerName: "Allain",
        size: "L",
        qty: 2,
        variant: "Jersey",
        area: "Cebu",
        paid: true,
        paymentNote: "",
        naabot: false,
        claimed: false,
      },
      "2026-12-22T02:00:00.000Z"
    ),
    createOrderRecord(
      {
        designId: d2.id,
        batchId: b2.id,
        customerName: "Allain",
        size: "L",
        qty: 1,
        variant: "Sleeves",
        area: "Cebu",
        paid: false,
        paymentNote: "",
        naabot: false,
        claimed: false,
      },
      "2026-12-22T03:00:00.000Z"
    )
  );

  const stats = computeStats(db, new Date("2026-12-22T09:00:00.000Z"));
  assert.equal(stats.allTimePieces, 3);
  assert.equal(stats.thisMonthPieces, 3);
  assert.equal(stats.unpaidOrders, 1);
  assert.equal(stats.overallSizes.L, 3);
  assert.equal(stats.perDesign[0].design.id, d0.id);
  assert.equal(stats.topCustomers[0].name, "Allain");
  assert.equal(stats.topCustomers[0].totalPieces, 3);
  assert.equal(stats.topCustomers[0].designs.length, 2);
});

test("atomic JSON store persists across restart and recovers from backup", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gad-order-desk-test-"));
  try {
    const db = createSeedDB("2026-12-22T01:00:00.000Z");
    const d0 = db.designs[0];
    const b0 = db.batches.find((b) => b.designId === d0.id)!;
    db.orders.push(
      createOrderRecord({
        designId: d0.id,
        batchId: b0.id,
        customerName: "Persistence Check",
        size: "XL",
        qty: 2,
        variant: "Jersey",
        area: "Cortes",
        paid: true,
        paymentNote: "",
        naabot: true,
        claimed: false,
      })
    );

    store.writeRawDB(db, tmpDir);
    const loaded = normalizeDB(store.readRawDB(tmpDir));
    assert.equal(loaded.orders.length, 1);
    assert.equal(loaded.orders[0].customerName, "Persistence Check");

    // Second write creates .bak; corrupt primary and verify automatic backup recovery
    store.writeRawDB(loaded, tmpDir);
    const dbFile = store.getDbFilePath(tmpDir);
    fs.writeFileSync(dbFile, "{corrupted json", "utf8");
    const recovered = normalizeDB(store.readRawDB(tmpDir));
    assert.equal(recovered.orders.length, 1);
    assert.equal(recovered.orders[0].customerName, "Persistence Check");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("computeMoney calculates ₱400 boss remit + ₱50 commission and excludes Free items", () => {
  const db = createSeedDB("2026-12-22T01:00:00.000Z");
  const d0 = db.designs[0];
  const b0 = db.batches.find((b) => b.designId === d0.id)!;

  const orders = [
    createOrderRecord({
      designId: d0.id,
      batchId: b0.id,
      customerName: "Paid Buyer",
      size: "M",
      qty: 2,
      variant: "Jersey",
      area: "Cebu",
      paid: true,
      paymentNote: "",
      naabot: false,
      claimed: false,
    }),
    createOrderRecord({
      designId: d0.id,
      batchId: b0.id,
      customerName: "Unpaid Buyer",
      size: "L",
      qty: 1,
      variant: "Sleeves",
      area: "Inab",
      paid: false,
      paymentNote: "",
      naabot: false,
      claimed: false,
    }),
    createOrderRecord({
      designId: d0.id,
      batchId: b0.id,
      customerName: "Ybanez",
      size: "M",
      qty: 2,
      variant: "Free",
      area: "",
      paid: true,
      paymentNote: "",
      naabot: true,
      claimed: true,
    }),
  ];

  const money = computeMoney(orders, db.pricing);
  assert.equal(money.billablePieces, 3);
  assert.equal(money.freePieces, 2);
  assert.equal(money.unitPrice, 450);
  assert.equal(money.grossSales, 1350);
  assert.equal(money.bossRemit, 1200);
  assert.equal(money.commission, 150);
  assert.equal(money.collectedGross, 900);
  assert.equal(money.collectedBoss, 800);
  assert.equal(money.collectedCommission, 100);
  assert.equal(money.uncollectedGross, 450);
  assert.equal(money.uncollectedCommission, 50);
});
