import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload, X } from "lucide-react";
import { Design, Order, OrderDeskDB } from "../../shared/types";
import {
  contrastForeground,
  exportOrdersCsv,
  formatDateTime,
  makeId,
  normalizeDB,
  parseCsvOrders,
  slugify,
} from "../../shared/domain";

/** Shared modal/drawer keyboard helper: Escape closes and focus returns to trigger. */
export function useDialogA11y(onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prev?.focus?.();
    };
  }, []);
}

/* ---------- Customer History Drawer ---------- */
interface CustomerDrawerProps {
  customerName: string;
  db: OrderDeskDB;
  onClose: () => void;
  onUpdateOrder: (orderId: string, patch: Partial<Order>) => void;
}

export function CustomerHistoryDrawer({
  customerName,
  db,
  onClose,
  onUpdateOrder,
}: CustomerDrawerProps) {
  useDialogA11y(onClose);
  const key = customerName.trim().toLowerCase();
  const designMap = useMemo(() => new Map(db.designs.map((d) => [d.id, d])), [db.designs]);
  const batchMap = useMemo(() => new Map(db.batches.map((b) => [b.id, b])), [db.batches]);

  const history = useMemo(
    () =>
      db.orders
        .filter((o) => o.customerName.trim().toLowerCase() === key)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.orders, key]
  );

  const totalPieces = history.reduce((sum, o) => sum + o.qty, 0);
  const unpaid = history.filter((o) => !o.paid).length;
  const unclaimed = history.filter((o) => !o.claimed).length;

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-drawer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="customer-drawer-title">{customerName}</h3>
            <span className="sub-note">
              {history.length} {history.length === 1 ? "order" : "orders"} across GAD Lifestyle
            </span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close customer history"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="metric-rail" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          <div className="metric-cell" style={{ padding: "12px 14px", borderBottom: "none" }}>
            <span className="metric-label">Pieces</span>
            <span className="metric-value" style={{ fontSize: "1.45rem" }}>
              {totalPieces}
            </span>
          </div>
          <div className="metric-cell" style={{ padding: "12px 14px", borderBottom: "none" }}>
            <span className="metric-label">Unpaid</span>
            <span className="metric-value" style={{ fontSize: "1.45rem", color: "var(--warn-fg)" }}>
              {unpaid}
            </span>
          </div>
          <div className="metric-cell" style={{ padding: "12px 14px", borderBottom: "none" }}>
            <span className="metric-label">Unclaimed</span>
            <span className="metric-value" style={{ fontSize: "1.45rem" }}>
              {unclaimed}
            </span>
          </div>
        </div>

        <div className="drawer-list">
          {history.map((o) => {
            const design = designMap.get(o.designId);
            const batch = batchMap.get(o.batchId);
            return (
              <div key={o.id} className="drawer-row">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span
                      className="design-swatch"
                      aria-hidden="true"
                      style={{ background: design?.palette.accent ?? "var(--accent)" }}
                    />
                    <strong>
                      {design?.name ?? "Design"} · {batch?.name ?? "Batch"}
                    </strong>
                  </div>
                  <span className="size-chip">
                    <strong>{o.size}</strong> × {o.qty} ({o.variant})
                  </span>
                </div>
                <span className="sub-note" style={{ marginTop: 0 }}>
                  {formatDateTime(o.createdAt)}
                  {o.area ? ` · ${o.area}` : ""}
                  {o.paymentNote ? ` · ${o.paymentNote}` : ""}
                </span>
                <div className="pill-group">
                  <button
                    type="button"
                    className={`status-pill ${o.paid ? "paid" : ""}`}
                    aria-pressed={o.paid}
                    onClick={() => onUpdateOrder(o.id, { paid: !o.paid })}
                  >
                    {o.paid ? "Paid" : "Unpaid"}
                  </button>
                  <button
                    type="button"
                    className={`status-pill ${o.naabot ? "naabot" : ""}`}
                    aria-pressed={o.naabot}
                    onClick={() => onUpdateOrder(o.id, { naabot: !o.naabot })}
                  >
                    {o.naabot ? "Naabot" : "Pending"}
                  </button>
                  <button
                    type="button"
                    className={`status-pill ${o.claimed ? "claimed" : ""}`}
                    aria-pressed={o.claimed}
                    onClick={() => onUpdateOrder(o.id, { claimed: !o.claimed })}
                  >
                    {o.claimed ? "Claimed" : "Unclaimed"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

/* ---------- Add Custom Design Modal ---------- */
interface NewDesignModalProps {
  onClose: () => void;
  onCreate: (design: Design) => void;
}

export function NewDesignModal({ onClose, onCreate }: NewDesignModalProps) {
  useDialogA11y(onClose);
  const [name, setName] = useState("");
  const [accent, setAccent] = useState("#FF3B3B");
  const [note, setNote] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const slug = slugify(trimmed);
    onCreate({
      id: makeId(`des-${slug}`),
      name: trimmed,
      slug,
      note: note.trim() || "Custom drop",
      palette: {
        bg: "#0D0D10",
        fg: "#F4F4F2",
        accent,
        accentFg: contrastForeground(accent),
      },
      isCustom: true,
      createdAt: now,
    });
    onClose();
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-design-title"
        style={{ maxWidth: 500 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-header">
          <h3 id="new-design-title">Add Custom Design</h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close add design modal"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="field">
          <label htmlFor="new-design-name">Design Name *</label>
          <input
            id="new-design-name"
            className="input"
            placeholder="e.g. Midnight Gold or Team Custom"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            required
          />
        </div>

        <div className="entry-row">
          <div className="field">
            <label htmlFor="new-design-accent">Accent Color</label>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="color"
                aria-label="Pick accent color"
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
                style={{ width: 44, height: 36, background: "none", border: "none", cursor: "pointer" }}
              />
              <input
                id="new-design-accent"
                className="input"
                style={{ width: 110, fontFamily: "var(--mono)" }}
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
              />
            </div>
          </div>

          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="new-design-note">Drop Note (Optional)</label>
            <input
              id="new-design-note"
              className="input"
              placeholder="e.g. Pre-order open · Limited run"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <div
          className="slip-hero"
          style={{
            background: "#0D0D10",
            color: "#F4F4F2",
            padding: "14px 16px",
            borderColor: accent,
          }}
        >
          <h3 style={{ fontSize: "1.25rem" }}>{name.trim() || "New GAD Design"}</h3>
          <span
            className="total-chip"
            style={{
              alignSelf: "flex-start",
              background: accent,
              color: contrastForeground(accent),
            }}
          >
            Batch 1 Preview
          </span>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn">
            Create Design Slip
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------- Import / Backup Modal ---------- */
interface ImportExportModalProps {
  db: OrderDeskDB;
  dataPath: string;
  onClose: () => void;
  onImportOrders: (orders: Order[]) => void;
  onReplaceDB: (next: OrderDeskDB) => void;
  onNotify: (msg: string) => void;
}

export function ImportExportModal({
  db,
  dataPath,
  onClose,
  onImportOrders,
  onReplaceDB,
  onNotify,
}: ImportExportModalProps) {
  useDialogA11y(onClose);
  const [targetDesignId, setTargetDesignId] = useState(db.designs[0]?.id ?? "");
  const batchesForDesign = useMemo(
    () => db.batches.filter((b) => b.designId === targetDesignId),
    [db.batches, targetDesignId]
  );
  const [targetBatchId, setTargetBatchId] = useState(
    batchesForDesign.find((b) => b.status === "active")?.id ?? batchesForDesign[0]?.id ?? ""
  );
  const [csvText, setCsvText] = useState("");
  const [error, setError] = useState("");

  const effectiveBatchId = batchesForDesign.some((b) => b.id === targetBatchId)
    ? targetBatchId
    : batchesForDesign[0]?.id ?? "";

  const csvPreview = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseCsvOrders(csvText, targetDesignId, effectiveBatchId, db);
  }, [csvText, targetDesignId, effectiveBatchId, db]);

  async function saveFile(defaultName: string, content: string, ext: string, label: string) {
    if (window.gadDesk) {
      const res = await window.gadDesk.exportFile({
        defaultName,
        content,
        filters: [{ name: label, extensions: [ext] }],
      });
      if (!res.canceled) onNotify(`Exported ${defaultName}`);
      return;
    }
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = defaultName;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${defaultName}`);
  }

  async function pickFile(ext: string, label: string): Promise<string | null> {
    if (window.gadDesk) {
      const res = await window.gadDesk.openFile({
        filters: [{ name: label, extensions: [ext] }],
      });
      return res.canceled ? null : res.content ?? null;
    }
    return null;
  }

  async function handleExportJson() {
    const stamp = new Date().toISOString().slice(0, 10);
    await saveFile(
      `gad-order-desk-backup-${stamp}.json`,
      JSON.stringify(db, null, 2),
      "json",
      "JSON Backup"
    );
  }

  async function handleExportCsv() {
    const stamp = new Date().toISOString().slice(0, 10);
    await saveFile(`gad-orders-${stamp}.csv`, exportOrdersCsv(db), "csv", "CSV Spreadsheet");
  }

  async function handleRestoreJson() {
    setError("");
    const raw = await pickFile("json", "JSON Backup");
    if (!raw) return;
    try {
      const parsed = normalizeDB(JSON.parse(raw));
      onReplaceDB(parsed);
      onNotify(`Restored ${parsed.orders.length} orders from JSON backup.`);
      onClose();
    } catch {
      setError("Invalid JSON backup file.");
    }
  }

  async function handleLoadCsvFile() {
    setError("");
    const raw = await pickFile("csv", "CSV File");
    if (raw) setCsvText(raw);
  }

  function handleConfirmCsv() {
    if (!csvPreview || csvPreview.orders.length === 0) return;
    onImportOrders(csvPreview.orders);
    onNotify(`Imported ${csvPreview.orders.length} orders from CSV.`);
    onClose();
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-export-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="import-export-title">Import &amp; Backup</h3>
            <span className="sub-note">Local DB: {dataPath || "%APPDATA%\\GAD-Order-Desk\\orders-db.json"}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close import and backup modal"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Backup & Export (clean hairline section, zero nested card) */}
        <div className="modal-section">
          <strong style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--dim)" }}>
            Full Backup &amp; Export
          </strong>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-sm" onClick={handleExportJson}>
              <Download size={13} aria-hidden="true" /> Export JSON Backup
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleExportCsv}>
              <FileSpreadsheet size={13} aria-hidden="true" /> Export All Orders CSV
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleRestoreJson}>
              <Upload size={13} aria-hidden="true" /> Restore JSON Backup
            </button>
          </div>
        </div>

        {/* CSV Import from Google Sheets */}
        <div className="modal-section">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--dim)" }}>
              Import CSV (Google Sheets)
            </strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleLoadCsvFile}>
              <Upload size={13} aria-hidden="true" /> Load .csv File
            </button>
          </div>

          <span className="sub-note" style={{ marginTop: 0 }}>
            Supports columns: Name, Size, Qty, Variant, Area, Paid, Payment Note, Naabot, Claimed
            (and optional Design).
          </span>

          <div className="entry-row">
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="csv-target-design">Default Design</label>
              <select
                id="csv-target-design"
                className="select"
                value={targetDesignId}
                onChange={(e) => setTargetDesignId(e.target.value)}
              >
                {db.designs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="csv-target-batch">Default Batch</label>
              <select
                id="csv-target-batch"
                className="select"
                value={effectiveBatchId}
                onChange={(e) => setTargetBatchId(e.target.value)}
              >
                {batchesForDesign.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <textarea
            className="textarea"
            rows={5}
            aria-label="CSV orders input"
            placeholder={"Paste CSV text here or click Load .csv File...\nName,Size,Paid,Naabot,Claimed,Area\nWewing,S,Yes,No,No,Cebu"}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            style={{ fontFamily: "var(--mono)", fontSize: 12 }}
          />

          {csvPreview && (
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
              Ready to import <strong style={{ color: "var(--fg)" }}>{csvPreview.orders.length}</strong>{" "}
              orders
              {csvPreview.skippedRows > 0 ? ` (${csvPreview.skippedRows} empty rows skipped)` : ""}.
              {csvPreview.warnings.length > 0 && (
                <div style={{ color: "var(--warn-fg)", marginTop: 4 }}>
                  {csvPreview.warnings.slice(0, 3).join(" · ")}
                </div>
              )}
            </div>
          )}

          {error && (
            <div role="alert" style={{ color: "var(--danger-fg)", fontSize: 12.5 }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!csvPreview || csvPreview.orders.length === 0}
              onClick={handleConfirmCsv}
            >
              Import {csvPreview?.orders.length ?? 0} Orders
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
