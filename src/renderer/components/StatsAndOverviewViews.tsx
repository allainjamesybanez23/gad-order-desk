import { useMemo, useState } from "react";
import { MessageSquareShare, Plus } from "lucide-react";
import { OrderDeskDB, PricingConfig, SIZES } from "../../shared/types";
import { computeStats, formatPeso } from "../../shared/domain";

interface OverviewViewProps {
  db: OrderDeskDB;
  onSelectDesign: (designId: string) => void;
  onOpenMessengerAll: () => void;
  onOpenNewDesign: () => void;
}

export function OverviewView({
  db,
  onSelectDesign,
  onOpenMessengerAll,
  onOpenNewDesign,
}: OverviewViewProps) {
  const stats = useMemo(() => computeStats(db), [db]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="page-header">
        <div>
          <h2>All Active Orders</h2>
          <p className="page-header-sub">
            GAD Lifestyle · Grind All Day — Pick a design slip to log orders or generate a combined
            Boss summary.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost" onClick={onOpenNewDesign}>
            <Plus size={14} /> Custom Design
          </button>
          <button type="button" className="btn" onClick={onOpenMessengerAll}>
            <MessageSquareShare size={15} /> Copy for Messenger
            {stats.unsentPieces > 0 && ` (${stats.unsentPieces} Unsent)`}
          </button>
        </div>
      </div>

      <section className="metric-rail" aria-label="Order desk overview metrics">
        <div className="metric-cell">
          <span className="metric-label">Unsent to Boss</span>
          <span className="metric-value" style={{ color: "var(--accent)" }}>
            {stats.unsentPieces}
          </span>
          <span className="metric-sub">
            {stats.unsentOrders} {stats.unsentOrders === 1 ? "order" : "orders"} ready to copy
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">My Commission</span>
          <span className="metric-value" style={{ color: "var(--ok-fg)" }}>
            {formatPeso(stats.money.commission)}
          </span>
          <span className="metric-sub">
            {formatPeso(stats.money.collectedCommission)} paid ·{" "}
            {formatPeso(stats.money.uncollectedCommission)} pending
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Gross Sales</span>
          <span className="metric-value">{formatPeso(stats.money.grossSales)}</span>
          <span className="metric-sub">
            Boss: {formatPeso(stats.money.bossRemit)} · {stats.allTimePieces} pcs
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Unpaid</span>
          <span className="metric-value" style={{ color: "var(--warn-fg)" }}>
            {stats.unpaidOrders}
          </span>
          <span className="metric-sub">
            {formatPeso(stats.money.uncollectedGross)} to collect
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Not Naabot</span>
          <span className="metric-value" style={{ color: "var(--info-fg)" }}>
            {stats.notArrivedOrders}
          </span>
          <span className="metric-sub">In production / transit</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Unclaimed</span>
          <span className="metric-value">{stats.unclaimedOrders}</span>
          <span className="metric-sub">Pending release</span>
        </div>
      </section>

      <section>
        <div className="section-header">
          <h3>Signature &amp; Custom Design Slips</h3>
          <span style={{ fontSize: 12, color: "var(--dim)" }}>
            Select a design to log orders
          </span>
        </div>

        <div className="design-cards-grid">
          {db.designs.map((design) => {
            const activeBatches = db.batches.filter(
              (b) => b.designId === design.id && b.status === "active"
            );
            const activeBatch =
              activeBatches[activeBatches.length - 1] ??
              db.batches.find((b) => b.designId === design.id);
            const designOrders = db.orders.filter(
              (o) => o.designId === design.id && o.batchId === activeBatch?.id
            );
            const activePieces = designOrders.reduce((s, o) => s + o.qty, 0);
            const unsentPieces = designOrders
              .filter((o) => !o.sentToBossAt)
              .reduce((s, o) => s + o.qty, 0);

            return (
              <button
                key={design.id}
                type="button"
                className="design-tile"
                onClick={() => onSelectDesign(design.id)}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                    <span
                      className="design-swatch"
                      aria-hidden="true"
                      style={{ background: design.palette.accent }}
                    />
                    <strong style={{ fontSize: 15, lineHeight: 1.2 }}>{design.name}</strong>
                  </div>
                  {unsentPieces > 0 && (
                    <span
                      className="nav-badge"
                      style={{
                        background: design.palette.accent,
                        color: design.palette.accentFg,
                      }}
                    >
                      {unsentPieces} new
                    </span>
                  )}
                </div>

                <span style={{ fontSize: 12, color: "var(--muted)" }}>
                  {activeBatch?.name ?? "Batch 1"} · {design.note || "Active slip"}
                </span>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    width: "100%",
                    fontSize: 12.5,
                    paddingTop: 4,
                    borderTop: "1px solid var(--line)",
                    color: "var(--muted)",
                  }}
                >
                  <span>
                    <strong style={{ color: "var(--fg)" }}>{activePieces}</strong>{" "}
                    {activePieces === 1 ? "pc" : "pcs"} in batch
                  </span>
                  <span>
                    {designOrders.length} {designOrders.length === 1 ? "order" : "orders"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

interface StatsViewProps {
  db: OrderDeskDB;
  onSelectCustomer: (name: string) => void;
  onUpdatePricing: (pricing: PricingConfig) => void;
}

export function StatsAnalyticsView({
  db,
  onSelectCustomer,
  onUpdatePricing,
}: StatsViewProps) {
  const stats = useMemo(() => computeStats(db), [db]);
  const [sizeScope, setSizeScope] = useState<string>("all");

  const maxDesignPieces = Math.max(1, ...stats.perDesign.map((d) => d.totalPieces));

  const activeSizeCounts = useMemo(() => {
    if (sizeScope === "all") return stats.overallSizes;
    const found = stats.perDesign.find((d) => d.design.id === sizeScope);
    return found ? found.sizeCounts : stats.overallSizes;
  }, [sizeScope, stats]);

  const activeSizeAccent = useMemo(() => {
    if (sizeScope === "all") return "var(--accent)";
    return stats.perDesign.find((d) => d.design.id === sizeScope)?.design.palette.accent ?? "var(--accent)";
  }, [sizeScope, stats]);

  const maxSizeCount = Math.max(1, ...SIZES.map((s) => activeSizeCounts[s] || 0));
  const totalScopedSizePieces = SIZES.reduce((sum, s) => sum + (activeSizeCounts[s] || 0), 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="page-header">
        <div>
          <h2>Stats &amp; Analytics</h2>
          <p className="page-header-sub">
            Best-selling designs, size forecasting for restocks, repeat customers, and batch
            performance.
          </p>
        </div>
      </div>

      {/* Revenue & Commission Ledger (zero nested cards) */}
      <section className="panel" style={{ display: "flex", flexDirection: "column", gap: 14, paddingBottom: 0 }}>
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
            <h3 style={{ fontSize: "1.1rem" }}>Revenue &amp; Commission</h3>
            <span className="sub-note">
              Selling at {formatPeso(stats.money.unitPrice)}/pc ({formatPeso(db.pricing.basePrice)}{" "}
              boss + {formatPeso(db.pricing.commission)} commission)
              {stats.money.freePieces > 0
                ? ` · ${stats.money.freePieces} free pcs excluded`
                : ""}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                color: "var(--muted)",
              }}
            >
              Base (₱)
              <input
                type="number"
                min={0}
                className="input"
                style={{ width: 82, padding: "5px 8px", fontSize: 13 }}
                value={db.pricing.basePrice}
                onChange={(e) =>
                  onUpdatePricing({
                    ...db.pricing,
                    basePrice: Math.max(0, parseInt(e.target.value || "0", 10) || 0),
                  })
                }
              />
            </label>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                color: "var(--muted)",
              }}
            >
              Commission (₱)
              <input
                type="number"
                min={0}
                className="input"
                style={{ width: 74, padding: "5px 8px", fontSize: 13 }}
                value={db.pricing.commission}
                onChange={(e) =>
                  onUpdatePricing({
                    ...db.pricing,
                    commission: Math.max(0, parseInt(e.target.value || "0", 10) || 0),
                  })
                }
              />
            </label>
          </div>
        </div>

        <div className="ledger-band" style={{ borderBottom: "none" }}>
          <div className="metric-cell">
            <span className="metric-label">My Total Commission</span>
            <span className="metric-value" style={{ color: "var(--ok-fg)" }}>
              {formatPeso(stats.money.commission)}
            </span>
            <span className="metric-sub">
              Collected: {formatPeso(stats.money.collectedCommission)} · Pending:{" "}
              {formatPeso(stats.money.uncollectedCommission)}
            </span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">This Month Commission</span>
            <span className="metric-value" style={{ color: "var(--accent)" }}>
              {formatPeso(stats.thisMonthMoney.commission)}
            </span>
            <span className="metric-sub">
              {stats.thisMonthMoney.billablePieces} billable pcs ({formatPeso(stats.thisMonthMoney.grossSales)} sales)
            </span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">Total Gross Sales</span>
            <span className="metric-value">{formatPeso(stats.money.grossSales)}</span>
            <span className="metric-sub">
              Collected: {formatPeso(stats.money.collectedGross)} · Unpaid:{" "}
              {formatPeso(stats.money.uncollectedGross)}
            </span>
          </div>
          <div className="metric-cell">
            <span className="metric-label">Remit to Boss</span>
            <span className="metric-value">{formatPeso(stats.money.bossRemit)}</span>
            <span className="metric-sub">
              Collected: {formatPeso(stats.money.collectedBoss)} ({stats.money.billablePieces} pcs ×{" "}
              {formatPeso(db.pricing.basePrice)})
            </span>
          </div>
        </div>
      </section>

      {/* Fulfillment Scoreboard Rail */}
      <section className="metric-rail" aria-label="Volume and fulfillment summary">
        <div className="metric-cell">
          <span className="metric-label">All-Time Pieces</span>
          <span className="metric-value">{stats.allTimePieces}</span>
          <span className="metric-sub">{stats.allTimeOrders} total orders</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">This Month</span>
          <span className="metric-value" style={{ color: "var(--accent)" }}>
            {stats.thisMonthPieces}
          </span>
          <span className="metric-sub">{stats.thisMonthOrders} orders this month</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Pending Payment</span>
          <span className="metric-value" style={{ color: "var(--warn-fg)" }}>
            {stats.unpaidOrders}
          </span>
          <span className="metric-sub">Unpaid orders</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Not Yet Naabot</span>
          <span className="metric-value" style={{ color: "var(--info-fg)" }}>
            {stats.notArrivedOrders}
          </span>
          <span className="metric-sub">Awaiting arrival</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Unclaimed</span>
          <span className="metric-value">{stats.unclaimedOrders}</span>
          <span className="metric-sub">Not yet claimed</span>
        </div>
      </section>

      <div className="grid-2">
        {/* Orders per Design Bar Chart + Ranking */}
        <section
          className="panel"
          aria-label="Best-selling designs chart"
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          <h3 style={{ fontSize: "1.1rem" }}>Best-Selling Designs</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {stats.perDesign.map((item, idx) => {
              const ratio = item.totalPieces === 0 ? 0 : item.totalPieces / maxDesignPieces;
              const share =
                stats.allTimePieces > 0
                  ? Math.round((item.totalPieces / stats.allTimePieces) * 100)
                  : 0;
              return (
                <div
                  key={item.design.id}
                  className="bar-row"
                  title={`${item.design.name}: ${item.totalPieces} pcs (${share}% of total) · ${formatPeso(item.money.commission)} commission`}
                >
                  <div
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontWeight: 600,
                    }}
                    title={item.design.name}
                  >
                    <span style={{ color: "var(--dim)", marginRight: 6 }}>#{idx + 1}</span>
                    {item.design.name}
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <div
                      className="bar-fill"
                      style={{
                        transform: `scaleX(${ratio})`,
                        background: item.design.palette.accent,
                      }}
                    />
                  </div>
                  <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <strong>{item.totalPieces} pcs</strong>
                    <span style={{ color: "var(--ok-fg)", fontSize: 11.5, marginLeft: 6 }}>
                      {formatPeso(item.money.commission)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Size Distribution Forecast */}
        <section
          className="panel"
          aria-label="Size distribution chart"
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <h3 style={{ fontSize: "1.1rem" }}>Size Distribution</h3>
            <select
              className="select"
              style={{ padding: "5px 10px", fontSize: 12.5 }}
              value={sizeScope}
              onChange={(e) => setSizeScope(e.target.value)}
              aria-label="Size breakdown design filter"
            >
              <option value="all">Overall (All Designs)</option>
              {db.designs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="size-bars">
            {SIZES.map((s) => {
              const count = activeSizeCounts[s] || 0;
              const ratio = count === 0 ? 0 : Math.max(0.08, count / maxSizeCount);
              const share =
                totalScopedSizePieces > 0
                  ? Math.round((count / totalScopedSizePieces) * 100)
                  : 0;
              return (
                <div
                  key={s}
                  className="size-col"
                  title={`${s}: ${count} pcs (${share}%)`}
                  aria-label={`Size ${s}: ${count} pieces (${share}%)`}
                >
                  <span className="size-col-val">{count}</span>
                  <div className="size-col-bar-wrap" aria-hidden="true">
                    <div
                      className="size-col-bar"
                      style={{
                        transform: `scaleY(${ratio})`,
                        background: activeSizeAccent,
                      }}
                    />
                  </div>
                  <span className="size-col-lbl">{s}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="grid-2">
        {/* Top / Repeat Customers Leaderboard */}
        <section className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 style={{ fontSize: "1.1rem" }}>Top &amp; Repeat Customers</h3>
          {stats.topCustomers.length === 0 ? (
            <span style={{ color: "var(--muted)" }}>No customers logged yet.</span>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Customer</th>
                    <th>Pieces</th>
                    <th>Orders</th>
                    <th>Designs</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topCustomers.slice(0, 12).map((c, idx) => (
                    <tr key={c.key}>
                      <td style={{ color: "var(--dim)" }}>{idx + 1}</td>
                      <td>
                        <button
                          type="button"
                          className="customer-link"
                          onClick={() => onSelectCustomer(c.name)}
                        >
                          {c.name}
                        </button>
                      </td>
                      <td>
                        <strong>{c.totalPieces}</strong>
                      </td>
                      <td>{c.orderCount}</td>
                      <td style={{ color: "var(--muted)", fontSize: 12 }}>
                        {c.designs.join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Batch-over-Batch History per Design */}
        <section className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 style={{ fontSize: "1.1rem" }}>Batch-over-Batch History</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {stats.perDesign
              .filter((d) => d.totalPieces > 0 || d.batches.length > 1)
              .map((item) => (
                <div
                  key={item.design.id}
                  style={{
                    paddingBottom: 10,
                    borderBottom: "1px solid var(--line)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span
                      className="design-swatch"
                      style={{ background: item.design.palette.accent }}
                    />
                    <strong>{item.design.name}</strong>
                    <span style={{ fontSize: 12, color: "var(--dim)" }}>
                      ({item.totalPieces} pcs total)
                    </span>
                  </div>
                  <div className="pill-group">
                    {item.batches.map((b) => (
                      <span key={b.batch.id} className="size-chip">
                        {b.batch.name}: <strong>{b.pieces} pcs</strong>
                        <span style={{ color: "var(--ok-fg)", marginLeft: 4 }}>
                          {formatPeso(b.money.commission)}
                        </span>
                        <span style={{ color: "var(--dim)", marginLeft: 4 }}>
                          ({b.paidCount}/{b.orderCount} paid)
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            {stats.allTimeOrders === 0 && (
              <span style={{ color: "var(--muted)" }}>
                Batch comparisons appear automatically as you log orders across batches.
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
