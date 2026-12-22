import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, RotateCcw, Search, Send, Trash2 } from "lucide-react";
import { Order, OrderDeskDB, SIZES } from "../../shared/types";
import { formatDateTime } from "../../shared/domain";

type SortKey = "createdAt" | "customerName" | "design" | "size" | "qty" | "paid";

interface HistoryViewProps {
  db: OrderDeskDB;
  onUpdateOrder: (orderId: string, patch: Partial<Order>) => void;
  onDeleteOrder: (orderId: string) => void;
  onSelectCustomer: (name: string) => void;
  onJumpToDesign: (designId: string, batchId: string) => void;
}

export function OrderHistoryView({
  db,
  onUpdateOrder,
  onDeleteOrder,
  onSelectCustomer,
  onJumpToDesign,
}: HistoryViewProps) {
  const [query, setQuery] = useState("");
  const [designFilter, setDesignFilter] = useState("all");
  const [batchFilter, setBatchFilter] = useState("all");
  const [sizeFilter, setSizeFilter] = useState("all");
  const [areaFilter, setAreaFilter] = useState("all");
  const [paidFilter, setPaidFilter] = useState("all");
  const [naabotFilter, setNaabotFilter] = useState("all");
  const [claimedFilter, setClaimedFilter] = useState("all");
  const [sentFilter, setSentFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  function toggleSort(key: SortKey) {
    if (sortBy === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(key === "createdAt" || key === "qty" ? "desc" : "asc");
    }
  }

  const designMap = useMemo(() => new Map(db.designs.map((d) => [d.id, d])), [db.designs]);
  const batchMap = useMemo(() => new Map(db.batches.map((b) => [b.id, b])), [db.batches]);

  const availableBatches = useMemo(() => {
    const list =
      designFilter === "all"
        ? db.batches
        : db.batches.filter((b) => b.designId === designFilter);
    return [...list].sort((a, b) => a.number - b.number);
  }, [db.batches, designFilter]);

  const areas = useMemo(() => {
    const set = new Set(db.orders.map((o) => o.area.trim()).filter(Boolean));
    return Array.from(set).sort();
  }, [db.orders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.orders
      .filter((o) => {
        if (designFilter !== "all" && o.designId !== designFilter) return false;
        if (batchFilter !== "all" && o.batchId !== batchFilter) return false;
        if (sizeFilter !== "all" && o.size !== sizeFilter) return false;
        if (areaFilter !== "all" && o.area.trim().toLowerCase() !== areaFilter.toLowerCase())
          return false;
        if (paidFilter === "paid" && !o.paid) return false;
        if (paidFilter === "unpaid" && o.paid) return false;
        if (naabotFilter === "yes" && !o.naabot) return false;
        if (naabotFilter === "no" && o.naabot) return false;
        if (claimedFilter === "yes" && !o.claimed) return false;
        if (claimedFilter === "no" && o.claimed) return false;
        if (sentFilter === "sent" && !o.sentToBossAt) return false;
        if (sentFilter === "unsent" && o.sentToBossAt) return false;
        if (q) {
          const hay = [
            o.customerName,
            o.area,
            o.variant,
            o.paymentNote,
            designMap.get(o.designId)?.name ?? "",
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortDir === "asc" ? 1 : -1;
        if (sortBy === "customerName") return a.customerName.localeCompare(b.customerName) * dir;
        if (sortBy === "design") {
          const da = designMap.get(a.designId)?.name ?? "";
          const dbName = designMap.get(b.designId)?.name ?? "";
          return da.localeCompare(dbName) * dir;
        }
        if (sortBy === "size") return (SIZES.indexOf(a.size) - SIZES.indexOf(b.size)) * dir;
        if (sortBy === "qty") return (a.qty - b.qty) * dir;
        if (sortBy === "paid") return (Number(a.paid) - Number(b.paid)) * dir;
        return a.createdAt.localeCompare(b.createdAt) * dir;
      });
  }, [
    db.orders,
    query,
    designFilter,
    batchFilter,
    sizeFilter,
    areaFilter,
    paidFilter,
    naabotFilter,
    claimedFilter,
    sentFilter,
    designMap,
    sortBy,
    sortDir,
  ]);

  const totalPieces = filtered.reduce((sum, o) => sum + o.qty, 0);

  function resetFilters() {
    setQuery("");
    setDesignFilter("all");
    setBatchFilter("all");
    setSizeFilter("all");
    setAreaFilter("all");
    setPaidFilter("all");
    setNaabotFilter("all");
    setClaimedFilter("all");
    setSentFilter("all");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="page-header">
        <div>
          <h2>Order History</h2>
          <p className="page-header-sub">
            Showing {filtered.length} orders ({totalPieces} pcs) across all GAD designs and batches.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
          <RotateCcw size={13} /> Reset Filters
        </button>
      </div>

      <section className="filter-bar">
        <div style={{ position: "relative", flex: "2 1 220px" }}>
          <Search
            size={14}
            style={{
              position: "absolute",
              left: 11,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--dim)",
            }}
          />
          <input
            className="input"
            style={{ width: "100%", paddingLeft: 32 }}
            placeholder="Search customer, area, variant, note…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <select
          className="select"
          value={designFilter}
          onChange={(e) => {
            setDesignFilter(e.target.value);
            setBatchFilter("all");
          }}
          aria-label="Filter by design"
        >
          <option value="all">All Designs</option>
          {db.designs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          aria-label="Filter by batch"
        >
          <option value="all">All Batches</option>
          {availableBatches.map((b) => (
            <option key={b.id} value={b.id}>
              {designFilter === "all"
                ? `${designMap.get(b.designId)?.name ?? ""} · ${b.name}`
                : b.name}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={sizeFilter}
          onChange={(e) => setSizeFilter(e.target.value)}
          aria-label="Filter by size"
        >
          <option value="all">All Sizes</option>
          {SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={areaFilter}
          onChange={(e) => setAreaFilter(e.target.value)}
          aria-label="Filter by area"
        >
          <option value="all">All Areas</option>
          {areas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={paidFilter}
          onChange={(e) => setPaidFilter(e.target.value)}
          aria-label="Filter by payment"
        >
          <option value="all">Paid: Any</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Unpaid</option>
        </select>

        <select
          className="select"
          value={naabotFilter}
          onChange={(e) => setNaabotFilter(e.target.value)}
          aria-label="Filter by arrival"
        >
          <option value="all">Naabot: Any</option>
          <option value="yes">Naabot</option>
          <option value="no">Not Yet</option>
        </select>

        <select
          className="select"
          value={claimedFilter}
          onChange={(e) => setClaimedFilter(e.target.value)}
          aria-label="Filter by claimed"
        >
          <option value="all">Claimed: Any</option>
          <option value="yes">Claimed</option>
          <option value="no">Unclaimed</option>
        </select>

        <select
          className="select"
          value={sentFilter}
          onChange={(e) => setSentFilter(e.target.value)}
          aria-label="Filter by sent to boss"
        >
          <option value="all">Boss: Any</option>
          <option value="unsent">Unsent</option>
          <option value="sent">Sent to Boss</option>
        </select>
      </section>

      <section className="table-wrap">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <strong>No orders match your filters</strong>
            <span>Try clearing a filter or add orders inside a design slip.</span>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  {(
                    [
                      ["customerName", "Customer"],
                      ["design", "Design / Batch"],
                      ["size", "Size"],
                      ["qty", "Qty"],
                    ] as [SortKey, string][]
                  ).map(([key, label]) => (
                    <th
                      key={key}
                      aria-sort={
                        sortBy === key ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                      }
                    >
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => toggleSort(key)}
                      >
                        {label}
                        {sortBy === key &&
                          (sortDir === "asc" ? (
                            <ArrowUp size={12} aria-hidden="true" />
                          ) : (
                            <ArrowDown size={12} aria-hidden="true" />
                          ))}
                      </button>
                    </th>
                  ))}
                  <th>Variant</th>
                  <th>Area</th>
                  <th
                    aria-sort={
                      sortBy === "paid" ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                    }
                  >
                    <button
                      type="button"
                      className="sort-btn"
                      onClick={() => toggleSort("paid")}
                    >
                      Paid
                      {sortBy === "paid" &&
                        (sortDir === "asc" ? (
                          <ArrowUp size={12} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={12} aria-hidden="true" />
                        ))}
                    </button>
                  </th>
                  <th>Naabot</th>
                  <th>Claimed</th>
                  <th
                    aria-sort={
                      sortBy === "createdAt"
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <button
                      type="button"
                      className="sort-btn"
                      onClick={() => toggleSort("createdAt")}
                    >
                      Boss
                      {sortBy === "createdAt" &&
                        (sortDir === "asc" ? (
                          <ArrowUp size={12} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={12} aria-hidden="true" />
                        ))}
                    </button>
                  </th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => {
                  const design = designMap.get(o.designId);
                  const batch = batchMap.get(o.batchId);
                  return (
                    <tr key={o.id}>
                      <td>
                        <button
                          type="button"
                          className="customer-link"
                          onClick={() => onSelectCustomer(o.customerName)}
                        >
                          {o.customerName}
                        </button>
                        {o.paymentNote && <span className="sub-note">{o.paymentNote}</span>}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="customer-link"
                          style={{ fontWeight: 600 }}
                          onClick={() => onJumpToDesign(o.designId, o.batchId)}
                        >
                          <span
                            style={{
                              display: "inline-block",
                              width: 8,
                              height: 8,
                              borderRadius: 999,
                              background: design?.palette.accent ?? "#FF3B3B",
                              marginRight: 7,
                            }}
                          />
                          {design?.name ?? "Unknown"}
                        </button>
                        <span className="sub-note">{batch?.name ?? "Batch"}</span>
                      </td>
                      <td>
                        <strong>{o.size}</strong>
                      </td>
                      <td>{o.qty}</td>
                      <td>{o.variant}</td>
                      <td>{o.area || "—"}</td>
                      <td>
                        <button
                          type="button"
                          className={`status-pill ${o.paid ? "paid" : ""}`}
                          aria-pressed={o.paid}
                          onClick={() => onUpdateOrder(o.id, { paid: !o.paid })}
                        >
                          {o.paid ? "Paid" : "Unpaid"}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`status-pill ${o.naabot ? "naabot" : ""}`}
                          aria-pressed={o.naabot}
                          onClick={() => onUpdateOrder(o.id, { naabot: !o.naabot })}
                        >
                          {o.naabot ? "Naabot" : "Pending"}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`status-pill ${o.claimed ? "claimed" : ""}`}
                          aria-pressed={o.claimed}
                          onClick={() => onUpdateOrder(o.id, { claimed: !o.claimed })}
                        >
                          {o.claimed ? "Claimed" : "Unclaimed"}
                        </button>
                      </td>
                      <td>
                        {o.sentToBossAt ? (
                          <span
                            className="status-pill sent"
                            title={formatDateTime(o.sentToBossAt)}
                          >
                            <Send size={10} aria-hidden="true" /> Sent
                          </span>
                        ) : (
                          <span className="status-pill unsent">Unsent</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => onDeleteOrder(o.id)}
                          title="Delete order"
                          aria-label={`Delete order for ${o.customerName}`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

interface DispatchHistoryViewProps {
  db: OrderDeskDB;
  onCopyText: (text: string) => Promise<void>;
  onOpenMessenger: () => void;
}

export function DispatchHistoryView({
  db,
  onCopyText,
  onOpenMessenger,
}: DispatchHistoryViewProps) {
  const designMap = useMemo(() => new Map(db.designs.map((d) => [d.id, d])), [db.designs]);
  const sorted = useMemo(
    () => [...db.dispatches].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.dispatches]
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="page-header">
        <div>
          <h2>Messenger Dispatch Log</h2>
          <p className="page-header-sub">
            Every order slip marked as sent to the boss — click Copy Again anytime.
          </p>
        </div>
        <button type="button" className="btn" onClick={onOpenMessenger}>
          <Send size={14} /> New Boss Slip
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="panel empty-state">
          <strong>No dispatches sent yet</strong>
          <span>
            Use "Copy for Messenger" on any design slip or Overview and mark orders as sent to keep
            a clean audit trail.
          </span>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {sorted.map((rec) => (
            <article key={rec.id} className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 15 }}>{rec.scopeLabel}</strong>
                    <span className="size-chip">
                      <strong>{rec.totalPieces} pcs</strong> · {rec.orderIds.length} orders
                    </span>
                    <span className="size-chip">
                      {rec.format === "compact" ? "Compact" : "Detailed"}
                    </span>
                  </div>
                  <span className="sub-note">
                    {formatDateTime(rec.createdAt)} ·{" "}
                    {rec.designIds
                      .map((id) => designMap.get(id)?.name ?? id)
                      .join(", ")}
                  </span>
                </div>

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onCopyText(rec.text)}
                >
                  <Copy size={13} /> Copy Again
                </button>
              </div>
              <pre className="messenger-preview" style={{ maxHeight: 200 }}>
                {rec.text}
              </pre>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
