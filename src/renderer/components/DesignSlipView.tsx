import { CSSProperties, FormEvent, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  Edit3,
  MessageSquareShare,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  Batch,
  COMMON_AREAS,
  Design,
  Order,
  OrderInput,
  PricingConfig,
  SIZES,
  SizeCode,
  VARIANT_PRESETS,
} from "../../shared/types";
import {
  computeMoney,
  formatDateTime,
  formatPeso,
  isLightHex,
  summarizeOrders,
} from "../../shared/domain";
import { useDialogA11y } from "./DrawersAndModals";

interface DesignSlipViewProps {
  design: Design;
  batches: Batch[];
  activeBatchId: string;
  orders: Order[];
  pricing: PricingConfig;
  customerSuggestions: string[];
  areaSuggestions: string[];
  onSelectBatch: (batchId: string) => void;
  onCreateBatch: (designId: string) => void;
  onToggleArchiveBatch: (batchId: string) => void;
  onAddOrder: (input: OrderInput) => void;
  onUpdateOrder: (orderId: string, patch: Partial<Order>) => void;
  onDeleteOrder: (orderId: string) => void;
  onOpenMessenger: () => void;
  onSelectCustomer: (customerName: string) => void;
}

export function DesignSlipView({
  design,
  batches,
  activeBatchId,
  orders,
  pricing,
  customerSuggestions,
  areaSuggestions,
  onSelectBatch,
  onCreateBatch,
  onToggleArchiveBatch,
  onAddOrder,
  onUpdateOrder,
  onDeleteOrder,
  onOpenMessenger,
  onSelectCustomer,
}: DesignSlipViewProps) {
  const [showArchived, setShowArchived] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [size, setSize] = useState<SizeCode>("M");
  const [qty, setQty] = useState(1);
  const [variant, setVariant] = useState("Jersey");
  const [area, setArea] = useState("");
  const [paid, setPaid] = useState(false);
  const [paymentNote, setPaymentNote] = useState("");
  const [naabot, setNaabot] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [slipFilter, setSlipFilter] = useState<"all" | "unpaid" | "unclaimed" | "unsent">("all");

  const nameInputRef = useRef<HTMLInputElement>(null);

  const currentBatch =
    batches.find((b) => b.id === activeBatchId) ??
    batches.find((b) => b.status === "active") ??
    batches[0];

  const visibleBatches = useMemo(() => {
    const sorted = [...batches].sort((a, b) => a.number - b.number);
    return showArchived
      ? sorted
      : sorted.filter((b) => b.status === "active" || b.id === currentBatch?.id);
  }, [batches, showArchived, currentBatch?.id]);

  const archivedCount = batches.filter((b) => b.status === "archived").length;

  const batchOrders = useMemo(
    () =>
      orders
        .filter((o) => o.designId === design.id && o.batchId === currentBatch?.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [orders, design.id, currentBatch?.id]
  );

  const summary = useMemo(() => summarizeOrders(batchOrders), [batchOrders]);
  const money = useMemo(() => computeMoney(batchOrders, pricing), [batchOrders, pricing]);

  const visibleOrders = useMemo(() => {
    if (slipFilter === "unpaid") return batchOrders.filter((o) => !o.paid);
    if (slipFilter === "unclaimed") return batchOrders.filter((o) => !o.claimed);
    if (slipFilter === "unsent") return batchOrders.filter((o) => !o.sentToBossAt);
    return batchOrders;
  }, [batchOrders, slipFilter]);

  const allAreas = useMemo(() => {
    const set = new Set<string>([...COMMON_AREAS, ...areaSuggestions]);
    return Array.from(set).filter(Boolean);
  }, [areaSuggestions]);

  const slipThemeStyle = {
    "--design-accent": design.palette.accent,
    "--design-accent-fg": design.palette.accentFg,
  } as CSSProperties;

  const heroStyle: CSSProperties = {
    background: design.palette.bg,
    color: design.palette.fg,
    borderColor: isLightHex(design.palette.bg)
      ? "rgba(17, 17, 17, 0.16)"
      : "rgba(244, 244, 242, 0.2)",
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!currentBatch) return;
    const trimmed = customerName.trim();
    if (!trimmed) {
      nameInputRef.current?.focus();
      return;
    }

    onAddOrder({
      designId: design.id,
      batchId: currentBatch.id,
      customerName: trimmed,
      size,
      qty: Math.max(1, Number(qty) || 1),
      variant: variant.trim() || "Jersey",
      area: area.trim(),
      paid,
      paymentNote: paymentNote.trim(),
      naabot,
      claimed,
    });

    setCustomerName("");
    setQty(1);
    setVariant("Jersey");
    setArea("");
    setPaid(false);
    setPaymentNote("");
    setNaabot(false);
    setClaimed(false);
    requestAnimationFrame(() => nameInputRef.current?.focus());
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, ...slipThemeStyle }}>
      {/* Per-Design Themed Header (no eyebrow kicker — heading leads directly) */}
      <section className="slip-hero" style={heroStyle}>
        <div className="slip-hero-top">
          <div className="slip-hero-title">
            <h2>{design.name}</h2>
            <div className="slip-hero-meta">
              <span>{currentBatch?.name ?? "Batch 1"}</span>
              {currentBatch?.status === "archived" && <span>· Archived</span>}
              {design.note && <span>· {design.note}</span>}
            </div>
          </div>

          <div className="slip-hero-actions">
            <button
              type="button"
              className="btn"
              style={{
                background: design.palette.accent,
                borderColor: design.palette.accent,
                color: design.palette.accentFg,
              }}
              onClick={onOpenMessenger}
            >
              <MessageSquareShare size={15} aria-hidden="true" />
              Copy for Messenger
              {summary.unsentPieces > 0 && ` (${summary.unsentPieces})`}
            </button>
            <button
              type="button"
              className="batch-pill"
              onClick={() => onCreateBatch(design.id)}
              title="Start a new batch for restocks or next drop"
            >
              <Plus size={13} aria-hidden="true" /> New Batch
            </button>
            {currentBatch && (
              <button
                type="button"
                className="batch-pill"
                onClick={() => onToggleArchiveBatch(currentBatch.id)}
                title={
                  currentBatch.status === "archived"
                    ? "Reopen this batch"
                    : "Archive this batch"
                }
              >
                {currentBatch.status === "archived" ? (
                  <>
                    <ArchiveRestore size={13} aria-hidden="true" /> Reopen
                  </>
                ) : (
                  <>
                    <Archive size={13} aria-hidden="true" /> Archive
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <div className="batch-bar">
          {visibleBatches.map((b) => {
            const bPieces = orders
              .filter((o) => o.batchId === b.id)
              .reduce((sum, o) => sum + o.qty, 0);
            return (
              <button
                key={b.id}
                type="button"
                className={`batch-pill ${b.id === currentBatch?.id ? "active" : ""} ${
                  b.status === "archived" ? "archived" : ""
                }`}
                onClick={() => onSelectBatch(b.id)}
              >
                {b.name} · {bPieces} pcs
                {b.status === "archived" ? " (Arch)" : ""}
              </button>
            );
          })}
          {archivedCount > 0 && (
            <button
              type="button"
              className="batch-pill"
              onClick={() => setShowArchived((s) => !s)}
            >
              {showArchived ? "Hide Archived" : `Show Archived (${archivedCount})`}
            </button>
          )}
        </div>
      </section>

      {/* Live Slip Summary Bar */}
      <section className="summary-strip" aria-label="Live slip summary">
        <div className="summary-sizes">
          {summary.bySize.length > 0 ? (
            summary.bySize.map((bucket) => (
              <span key={bucket.size} className="size-chip">
                {bucket.size}: <strong>{bucket.pieces}</strong>
              </span>
            ))
          ) : (
            <span style={{ color: "var(--muted)", fontWeight: 500 }}>
              No orders in {currentBatch?.name} yet
            </span>
          )}
          <span className="total-chip">Total: {summary.totalPieces} pcs</span>
        </div>

        <div className="summary-counters">
          <span>
            Paid: <strong>{summary.paidCount}/{summary.orderCount}</strong>
          </span>
          <span>
            Naabot: <strong>{summary.naabotCount}/{summary.orderCount}</strong>
          </span>
          <span>
            Claimed: <strong>{summary.claimedCount}/{summary.orderCount}</strong>
          </span>
          <span>
            Unsent: <strong>{summary.unsentPieces} pcs</strong>
          </span>
          <span style={{ color: "var(--line-strong)" }}>|</span>
          <span>
            Sales: <strong>{formatPeso(money.grossSales)}</strong>
          </span>
          <span>
            Boss: <strong>{formatPeso(money.bossRemit)}</strong>
          </span>
          <span>
            My Comm:{" "}
            <strong style={{ color: "var(--ok-fg)" }}>{formatPeso(money.commission)}</strong>
          </span>
        </div>
      </section>

      {/* Fast Keyboard-Friendly Order Entry Form */}
      <form className="entry-card" onSubmit={handleSubmit}>
        <div className="entry-row">
          <div className="field" style={{ flex: "2 1 220px" }}>
            <label htmlFor="entry-customer">Customer Name *</label>
            <input
              id="entry-customer"
              ref={nameInputRef}
              className="input"
              list="gad-customers"
              placeholder="Type name and press Enter…"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              autoFocus
              required
            />
            <datalist id="gad-customers">
              {customerSuggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="field">
            <label>Size</label>
            <div className="segmented" role="group" aria-label="Select size">
              {SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`choice-pill ${size === s ? "selected" : ""}`}
                  aria-pressed={size === s}
                  onClick={() => setSize(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="field" style={{ width: 78 }}>
            <label htmlFor="entry-qty">Qty</label>
            <input
              id="entry-qty"
              type="number"
              min={1}
              max={99}
              className="input"
              value={qty}
              onChange={(e) => setQty(Math.max(1, parseInt(e.target.value || "1", 10) || 1))}
            />
          </div>
        </div>

        <div className="entry-row">
          <div className="field">
            <label>Garment / Variant</label>
            <div className="pill-group">
              <div className="segmented" role="group" aria-label="Select garment or variant">
                {VARIANT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`choice-pill ${
                      variant.toLowerCase() === preset.toLowerCase() ? "selected" : ""
                    }`}
                    aria-pressed={variant.toLowerCase() === preset.toLowerCase()}
                    onClick={() => setVariant(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                className="input"
                style={{ width: 130, height: 35, padding: "0 10px" }}
                placeholder="Custom (e.g. Free)"
                value={
                  VARIANT_PRESETS.some((p) => p.toLowerCase() === variant.toLowerCase())
                    ? ""
                    : variant
                }
                onChange={(e) => setVariant(e.target.value || "Jersey")}
                aria-label="Custom garment or variant note"
              />
            </div>
          </div>

          <div className="field" style={{ flex: "1 1 150px" }}>
            <label htmlFor="entry-area">Area / Location</label>
            <input
              id="entry-area"
              className="input"
              list="gad-areas"
              placeholder="Cebu, Inab, Tagb…"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
            <datalist id="gad-areas">
              {allAreas.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>

          <div className="field" style={{ flex: "1 1 160px" }}>
            <label htmlFor="entry-paynote">Partial Payment / Note</label>
            <input
              id="entry-paynote"
              className="input"
              placeholder="e.g. 500 down, GCash"
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
            />
          </div>
        </div>

        <div
          className="entry-row"
          style={{ justifyContent: "space-between", alignItems: "center", paddingTop: 2 }}
        >
          <div className="pill-group" role="group" aria-label="Order status toggles">
            <button
              type="button"
              className={`toggle-pill ${paid ? "on-paid" : ""}`}
              aria-pressed={paid}
              onClick={() => setPaid((v) => !v)}
            >
              <Check size={13} aria-hidden="true" /> Paid
            </button>
            <button
              type="button"
              className={`toggle-pill ${naabot ? "on-naabot" : ""}`}
              aria-pressed={naabot}
              onClick={() => setNaabot((v) => !v)}
            >
              <Check size={13} aria-hidden="true" /> Naabot
            </button>
            <button
              type="button"
              className={`toggle-pill ${claimed ? "on-claimed" : ""}`}
              aria-pressed={claimed}
              onClick={() => setClaimed((v) => !v)}
            >
              <Check size={13} aria-hidden="true" /> Claimed
            </button>
          </div>

          <button
            type="submit"
            className="btn"
            style={{
              background: design.palette.accent,
              borderColor: design.palette.accent,
              color: design.palette.accentFg,
            }}
          >
            <Plus size={15} /> Add Order (Enter)
          </button>
        </div>
      </form>

      {/* Batch Orders Table */}
      <section className="table-wrap">
        {batchOrders.length > 0 && (
          <div className="table-toolbar">
            <div className="segmented" role="group" aria-label="Filter orders in this batch">
              {(
                [
                  ["all", `All (${batchOrders.length})`],
                  ["unpaid", `Unpaid (${summary.unpaidCount})`],
                  ["unclaimed", `Unclaimed (${summary.unclaimedCount})`],
                  ["unsent", `Unsent (${summary.unsentCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`choice-pill ${slipFilter === key ? "selected" : ""}`}
                  aria-pressed={slipFilter === key}
                  onClick={() => setSlipFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <span style={{ fontSize: 12, color: "var(--dim)" }}>
              Showing {visibleOrders.length} of {batchOrders.length} orders
            </span>
          </div>
        )}
        {batchOrders.length === 0 ? (
          <div className="empty-state">
            <strong>No orders in {design.name} ({currentBatch?.name})</strong>
            <span>Type a customer name above and press Enter to start logging orders.</span>
          </div>
        ) : visibleOrders.length === 0 ? (
          <div className="empty-state">
            <strong>No {slipFilter} orders in {currentBatch?.name}</strong>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSlipFilter("all")}
            >
              Show All Orders
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Size</th>
                  <th>Qty</th>
                  <th>Variant</th>
                  <th>Area</th>
                  <th>Paid</th>
                  <th>Naabot</th>
                  <th>Claimed</th>
                  <th>Boss</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <button
                        type="button"
                        className="customer-link"
                        onClick={() => onSelectCustomer(order.customerName)}
                      >
                        {order.customerName}
                      </button>
                      {order.paymentNote && (
                        <span className="sub-note">{order.paymentNote}</span>
                      )}
                    </td>
                    <td>
                      <strong>{order.size}</strong>
                    </td>
                    <td>{order.qty}</td>
                    <td>{order.variant}</td>
                    <td style={{ color: order.area ? "var(--fg)" : "var(--dim)" }}>
                      {order.area || "—"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`status-pill ${order.paid ? "paid" : ""}`}
                        aria-pressed={order.paid}
                        onClick={() => onUpdateOrder(order.id, { paid: !order.paid })}
                      >
                        {order.paid ? "Paid" : "Unpaid"}
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`status-pill ${order.naabot ? "naabot" : ""}`}
                        aria-pressed={order.naabot}
                        onClick={() => onUpdateOrder(order.id, { naabot: !order.naabot })}
                      >
                        {order.naabot ? "Naabot" : "Pending"}
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`status-pill ${order.claimed ? "claimed" : ""}`}
                        aria-pressed={order.claimed}
                        onClick={() => onUpdateOrder(order.id, { claimed: !order.claimed })}
                      >
                        {order.claimed ? "Claimed" : "Unclaimed"}
                      </button>
                    </td>
                    <td>
                      {order.sentToBossAt ? (
                        <span
                          className="status-pill sent"
                          title={`Sent ${formatDateTime(order.sentToBossAt)}`}
                        >
                          <Send size={10} aria-hidden="true" /> Sent
                        </span>
                      ) : (
                        <span className="status-pill unsent">Unsent</span>
                      )}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setEditingOrder(order)}
                        title="Edit order"
                        aria-label={`Edit order for ${order.customerName}`}
                        style={{ marginRight: 6 }}
                      >
                        <Edit3 size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => onDeleteOrder(order.id)}
                        title="Delete order"
                        aria-label={`Delete order for ${order.customerName}`}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Inline Edit Order Modal */}
      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          areaSuggestions={allAreas}
          onClose={() => setEditingOrder(null)}
          onSave={(patch) => {
            onUpdateOrder(editingOrder.id, patch);
            setEditingOrder(null);
          }}
        />
      )}
    </div>
  );
}

function EditOrderModal({
  order,
  areaSuggestions,
  onClose,
  onSave,
}: {
  order: Order;
  areaSuggestions: string[];
  onClose: () => void;
  onSave: (patch: Partial<Order>) => void;
}) {
  useDialogA11y(onClose);
  const [customerName, setCustomerName] = useState(order.customerName);
  const [size, setSize] = useState<SizeCode>(order.size);
  const [qty, setQty] = useState(order.qty);
  const [variant, setVariant] = useState(order.variant);
  const [area, setArea] = useState(order.area);
  const [paid, setPaid] = useState(order.paid);
  const [paymentNote, setPaymentNote] = useState(order.paymentNote);
  const [naabot, setNaabot] = useState(order.naabot);
  const [claimed, setClaimed] = useState(order.claimed);
  const [clearSent, setClearSent] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!customerName.trim()) return;
    onSave({
      customerName: customerName.trim(),
      size,
      qty: Math.max(1, qty),
      variant: variant.trim() || "Jersey",
      area: area.trim(),
      paid,
      paymentNote: paymentNote.trim(),
      naabot,
      claimed,
      ...(clearSent ? { sentToBossAt: null, dispatchId: null } : {}),
    });
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-order-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="modal-header">
          <h3 id="edit-order-title">Edit Order</h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close edit order modal"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="entry-row">
          <div className="field" style={{ flex: "2 1 220px" }}>
            <label htmlFor="edit-customer">Customer Name</label>
            <input
              id="edit-customer"
              className="input"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              autoFocus
              required
            />
          </div>
          <div className="field" style={{ width: 90 }}>
            <label htmlFor="edit-qty">Qty</label>
            <input
              id="edit-qty"
              type="number"
              min={1}
              className="input"
              value={qty}
              onChange={(e) => setQty(Math.max(1, parseInt(e.target.value || "1", 10) || 1))}
            />
          </div>
        </div>

        <div className="field">
          <label>Size</label>
          <div className="pill-group" role="group" aria-label="Edit size">
            {SIZES.map((s) => (
              <button
                key={s}
                type="button"
                className={`choice-pill ${size === s ? "selected" : ""}`}
                aria-pressed={size === s}
                onClick={() => setSize(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="entry-row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="edit-variant">Variant / Garment</label>
            <input
              id="edit-variant"
              className="input"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
            />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="edit-area">Area</label>
            <input
              id="edit-area"
              className="input"
              list="edit-areas"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
            <datalist id="edit-areas">
              {areaSuggestions.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="field">
          <label htmlFor="edit-paynote">Partial Payment / Note</label>
          <input
            id="edit-paynote"
            className="input"
            value={paymentNote}
            onChange={(e) => setPaymentNote(e.target.value)}
            placeholder="Optional note…"
          />
        </div>

        <div className="pill-group" role="group" aria-label="Edit order statuses">
          <button
            type="button"
            className={`toggle-pill ${paid ? "on-paid" : ""}`}
            aria-pressed={paid}
            onClick={() => setPaid((v) => !v)}
          >
            <Check size={13} aria-hidden="true" /> Paid
          </button>
          <button
            type="button"
            className={`toggle-pill ${naabot ? "on-naabot" : ""}`}
            aria-pressed={naabot}
            onClick={() => setNaabot((v) => !v)}
          >
            <Check size={13} aria-hidden="true" /> Naabot
          </button>
          <button
            type="button"
            className={`toggle-pill ${claimed ? "on-claimed" : ""}`}
            aria-pressed={claimed}
            onClick={() => setClaimed((v) => !v)}
          >
            <Check size={13} aria-hidden="true" /> Claimed
          </button>
          {order.sentToBossAt && (
            <button
              type="button"
              className="toggle-pill"
              aria-pressed={clearSent}
              onClick={() => setClearSent((v) => !v)}
            >
              {clearSent ? "Will Reset to Unsent" : "Reset Sent Status"}
            </button>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn">
            Save Changes
          </button>
        </div>
      </form>
    </div>
  );
}
