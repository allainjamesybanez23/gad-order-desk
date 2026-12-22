import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Check,
  Database,
  History,
  LayoutGrid,
  Plus,
  Send,
} from "lucide-react";
import {
  Batch,
  Design,
  DispatchRecord,
  MessengerFormat,
  MessengerScope,
  Order,
  OrderDeskDB,
  OrderInput,
  PricingConfig,
} from "../shared/types";
import { createOrderRecord, createSeedDB, makeId, normalizeDB } from "../shared/domain";
import { DesignSlipView } from "./components/DesignSlipView";
import { MessengerModal } from "./components/MessengerModal";
import { DispatchHistoryView, OrderHistoryView } from "./components/HistoryAndDispatchViews";
import { OverviewView, StatsAnalyticsView } from "./components/StatsAndOverviewViews";
import {
  CustomerHistoryDrawer,
  ImportExportModal,
  NewDesignModal,
} from "./components/DrawersAndModals";

type ActiveTab = "overview" | "history" | "dispatches" | "stats" | `design:${string}`;

const FALLBACK_STORAGE_KEY = "gad-order-desk-db-v1";

export function App() {
  const [db, setDb] = useState<OrderDeskDB>(() => createSeedDB());
  const [hydrated, setHydrated] = useState(false);
  const [appVersion, setAppVersion] = useState<string>(__APP_VERSION__);
  const [dataPath, setDataPath] = useState<string>("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [selectedBatchByDesign, setSelectedBatchByDesign] = useState<Record<string, string>>({});
  const [messengerState, setMessengerState] = useState<{
    open: boolean;
    scope: MessengerScope;
    designId?: string;
    batchId?: string;
  }>({ open: false, scope: "all-unsent" });
  const [customerDrawer, setCustomerDrawer] = useState<string | null>(null);
  const [newDesignOpen, setNewDesignOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);

  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 5000 : 2600);
  }, []);

  // Load persisted database from %APPDATA%\GAD-Order-Desk\orders-db.json
  useEffect(() => {
    let alive = true;
    async function hydrate() {
      try {
        if (window.gadDesk) {
          const [info, raw] = await Promise.all([
            window.gadDesk.getAppInfo(),
            window.gadDesk.loadDB(),
          ]);
          if (!alive) return;
          setAppVersion(info.version || __APP_VERSION__);
          setDataPath(info.dataPath || "");
          const normalized = normalizeDB(raw);
          setDb(normalized);
          if (!raw) {
            await window.gadDesk.saveDB(normalized);
          }
        } else {
          // Browser dev preview fallback
          const raw = localStorage.getItem(FALLBACK_STORAGE_KEY);
          const normalized = normalizeDB(raw ? JSON.parse(raw) : null);
          if (alive) setDb(normalized);
        }
      } catch (err) {
        console.error("Failed to load DB:", err);
      } finally {
        if (alive) setHydrated(true);
      }
    }
    hydrate();
    return () => {
      alive = false;
    };
  }, []);

  const persist = useCallback(
    (updater: (prev: OrderDeskDB) => OrderDeskDB) => {
      setDb((prev) => {
        const next = updater(prev);
        if (window.gadDesk) {
          window.gadDesk.saveDB(next).catch((err) => {
            console.error("Save failed:", err);
            showToast("Failed to save database!");
          });
        } else {
          try {
            localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore storage quota errors in dev preview
          }
        }
        return next;
      });
    },
    [showToast]
  );

  const getActiveBatchForDesign = useCallback(
    (designId: string): Batch | undefined => {
      const explicit = selectedBatchByDesign[designId];
      const designBatches = db.batches.filter((b) => b.designId === designId);
      if (explicit) {
        const found = designBatches.find((b) => b.id === explicit);
        if (found) return found;
      }
      const actives = designBatches
        .filter((b) => b.status === "active")
        .sort((a, b) => b.number - a.number);
      return actives[0] ?? designBatches[designBatches.length - 1];
    },
    [db.batches, selectedBatchByDesign]
  );

  const customerSuggestions = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of db.orders) {
      const k = o.customerName.trim().toLowerCase();
      if (k && !map.has(k)) map.set(k, o.customerName.trim());
    }
    return Array.from(map.values()).sort();
  }, [db.orders]);

  const areaSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const o of db.orders) {
      if (o.area.trim()) set.add(o.area.trim());
    }
    return Array.from(set).sort();
  }, [db.orders]);

  const totalUnsentPieces = useMemo(
    () => db.orders.filter((o) => !o.sentToBossAt).reduce((s, o) => s + o.qty, 0),
    [db.orders]
  );

  async function copyToClipboard(text: string) {
    if (window.gadDesk) {
      await window.gadDesk.copyText(text);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    }
    showToast("Copied to clipboard for Messenger!");
  }

  function handleAddOrder(input: OrderInput) {
    const order = createOrderRecord(input);
    persist((prev) => ({ ...prev, orders: [order, ...prev.orders] }));
    showToast(`Added ${order.customerName} (${order.size} × ${order.qty})`);
  }

  function handleUpdateOrder(orderId: string, patch: Partial<Order>) {
    const now = new Date().toISOString();
    persist((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId ? { ...o, ...patch, updatedAt: now } : o
      ),
    }));
  }

  function handleDeleteOrder(orderId: string) {
    const target = db.orders.find((o) => o.id === orderId);
    persist((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== orderId),
    }));
    if (target) {
      showToast(`Deleted ${target.customerName} (${target.size})`, () => {
        persist((prev) =>
          prev.orders.some((o) => o.id === target.id)
            ? prev
            : { ...prev, orders: [target, ...prev.orders] }
        );
        showToast(`Restored ${target.customerName}`);
      });
    } else {
      showToast("Order deleted");
    }
  }

  function handleCreateBatch(designId: string) {
    const designBatches = db.batches.filter((b) => b.designId === designId);
    const nextNum = Math.max(0, ...designBatches.map((b) => b.number)) + 1;
    const batch: Batch = {
      id: makeId("bat"),
      designId,
      number: nextNum,
      name: `Batch ${nextNum}`,
      status: "active",
      createdAt: new Date().toISOString(),
    };
    persist((prev) => ({ ...prev, batches: [...prev.batches, batch] }));
    setSelectedBatchByDesign((prev) => ({ ...prev, [designId]: batch.id }));
    showToast(`Created ${batch.name}`);
  }

  function handleToggleArchiveBatch(batchId: string) {
    persist((prev) => ({
      ...prev,
      batches: prev.batches.map((b) =>
        b.id === batchId
          ? { ...b, status: b.status === "archived" ? "active" : "archived" }
          : b
      ),
    }));
  }

  function handleCreateDesign(design: Design) {
    const firstBatch: Batch = {
      id: makeId("bat"),
      designId: design.id,
      number: 1,
      name: "Batch 1",
      status: "active",
      createdAt: design.createdAt,
    };
    persist((prev) => ({
      ...prev,
      designs: [...prev.designs, design],
      batches: [...prev.batches, firstBatch],
    }));
    setSelectedBatchByDesign((prev) => ({ ...prev, [design.id]: firstBatch.id }));
    setActiveTab(`design:${design.id}`);
    showToast(`Added design "${design.name}"`);
  }

  function handleMarkSent(payload: {
    scopeLabel: string;
    format: MessengerFormat;
    unsentOnly: boolean;
    designIds: string[];
    orderIds: string[];
    totalPieces: number;
    text: string;
  }) {
    const now = new Date().toISOString();
    const record: DispatchRecord = {
      id: makeId("dsp"),
      createdAt: now,
      ...payload,
    };
    const idSet = new Set(payload.orderIds);
    persist((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        idSet.has(o.id) ? { ...o, sentToBossAt: now, dispatchId: record.id, updatedAt: now } : o
      ),
      dispatches: [record, ...prev.dispatches],
    }));
    showToast(`Marked ${payload.orderIds.length} orders (${payload.totalPieces} pcs) as sent!`);
  }

  const activeDesign = activeTab.startsWith("design:")
    ? db.designs.find((d) => d.id === activeTab.slice(7))
    : undefined;
  const activeDesignBatch = activeDesign ? getActiveBatchForDesign(activeDesign.id) : undefined;

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand-bar">
          <img src="./gad-logo.png" alt="GAD Lifestyle" className="brand-logo" />
          <div className="brand-text">
            <h1>GAD Order Desk</h1>
            <div className="brand-sub">Grind All Day</div>
          </div>
        </div>

        <div className="sidebar-scroll">
          <div>
            <div className="nav-section-label">Workspace</div>
            <nav className="nav-list" aria-label="Workspace navigation">
              <button
                type="button"
                className={`nav-item ${activeTab === "overview" ? "active" : ""}`}
                aria-current={activeTab === "overview" ? "page" : undefined}
                onClick={() => setActiveTab("overview")}
              >
                <LayoutGrid size={16} aria-hidden="true" />
                <span className="nav-item-label">All Active Orders</span>
                {totalUnsentPieces > 0 && (
                  <span className="nav-badge hot">{totalUnsentPieces}</span>
                )}
              </button>
              <button
                type="button"
                className={`nav-item ${activeTab === "history" ? "active" : ""}`}
                aria-current={activeTab === "history" ? "page" : undefined}
                onClick={() => setActiveTab("history")}
              >
                <History size={16} aria-hidden="true" />
                <span className="nav-item-label">Order History</span>
                <span className="nav-badge">{db.orders.length}</span>
              </button>
              <button
                type="button"
                className={`nav-item ${activeTab === "dispatches" ? "active" : ""}`}
                aria-current={activeTab === "dispatches" ? "page" : undefined}
                onClick={() => setActiveTab("dispatches")}
              >
                <Send size={16} aria-hidden="true" />
                <span className="nav-item-label">Dispatch Log</span>
                {db.dispatches.length > 0 && (
                  <span className="nav-badge">{db.dispatches.length}</span>
                )}
              </button>
              <button
                type="button"
                className={`nav-item ${activeTab === "stats" ? "active" : ""}`}
                aria-current={activeTab === "stats" ? "page" : undefined}
                onClick={() => setActiveTab("stats")}
              >
                <BarChart3 size={16} aria-hidden="true" />
                <span className="nav-item-label">Stats &amp; Analytics</span>
              </button>
            </nav>
          </div>

          <div>
            <div className="nav-section-label">
              <span>Design Slips</span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 26, height: 26 }}
                onClick={() => setNewDesignOpen(true)}
                title="Add custom design"
                aria-label="Add custom design"
              >
                <Plus size={14} aria-hidden="true" />
              </button>
            </div>
            <nav className="nav-list" aria-label="Design slips">
              {db.designs.map((d) => {
                const unsent = db.orders
                  .filter((o) => o.designId === d.id && !o.sentToBossAt)
                  .reduce((s, o) => s + o.qty, 0);
                const total = db.orders
                  .filter((o) => o.designId === d.id)
                  .reduce((s, o) => s + o.qty, 0);
                const isActive = activeTab === `design:${d.id}`;
                return (
                  <button
                    key={d.id}
                    type="button"
                    className={`nav-item ${isActive ? "active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setActiveTab(`design:${d.id}`)}
                  >
                    <span
                      className="design-swatch"
                      aria-hidden="true"
                      style={{ background: d.palette.accent }}
                    />
                    <span className="nav-item-label">{d.name}</span>
                    {unsent > 0 ? (
                      <span
                        className="nav-badge"
                        style={{
                          background: d.palette.accent,
                          color: d.palette.accentFg,
                        }}
                        title={`${unsent} unsent pcs`}
                      >
                        {unsent}
                      </span>
                    ) : total > 0 ? (
                      <span className="nav-badge">{total}</span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: "100%" }}
            onClick={() => setBackupOpen(true)}
          >
            <Database size={13} /> Import / Backup
          </button>
          <div className="footer-meta">
            <span>Offline Local DB</span>
            <span className="version-pill">v{appVersion}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-area">
        {!hydrated ? (
          <div className="empty-state">Loading GAD Order Desk…</div>
        ) : activeTab === "overview" ? (
          <OverviewView
            db={db}
            onSelectDesign={(id) => setActiveTab(`design:${id}`)}
            onOpenMessengerAll={() =>
              setMessengerState({ open: true, scope: "all-unsent" })
            }
            onOpenNewDesign={() => setNewDesignOpen(true)}
          />
        ) : activeTab === "history" ? (
          <OrderHistoryView
            db={db}
            onUpdateOrder={handleUpdateOrder}
            onDeleteOrder={handleDeleteOrder}
            onSelectCustomer={(name) => setCustomerDrawer(name)}
            onJumpToDesign={(designId, batchId) => {
              setSelectedBatchByDesign((prev) => ({ ...prev, [designId]: batchId }));
              setActiveTab(`design:${designId}`);
            }}
          />
        ) : activeTab === "dispatches" ? (
          <DispatchHistoryView
            db={db}
            onCopyText={copyToClipboard}
            onOpenMessenger={() =>
              setMessengerState({ open: true, scope: "all-unsent" })
            }
          />
        ) : activeTab === "stats" ? (
          <StatsAnalyticsView
            db={db}
            onSelectCustomer={(name) => setCustomerDrawer(name)}
            onUpdatePricing={(pricing: PricingConfig) =>
              persist((prev) => ({ ...prev, pricing }))
            }
          />
        ) : activeDesign ? (
          <DesignSlipView
            design={activeDesign}
            batches={db.batches.filter((b) => b.designId === activeDesign.id)}
            activeBatchId={activeDesignBatch?.id ?? ""}
            orders={db.orders}
            pricing={db.pricing}
            customerSuggestions={customerSuggestions}
            areaSuggestions={areaSuggestions}
            onSelectBatch={(batchId) =>
              setSelectedBatchByDesign((prev) => ({
                ...prev,
                [activeDesign.id]: batchId,
              }))
            }
            onCreateBatch={handleCreateBatch}
            onToggleArchiveBatch={handleToggleArchiveBatch}
            onAddOrder={handleAddOrder}
            onUpdateOrder={handleUpdateOrder}
            onDeleteOrder={handleDeleteOrder}
            onOpenMessenger={() =>
              setMessengerState({
                open: true,
                scope: "current-batch",
                designId: activeDesign.id,
                batchId: activeDesignBatch?.id,
              })
            }
            onSelectCustomer={(name) => setCustomerDrawer(name)}
          />
        ) : null}
      </main>

      {/* Modals & Drawers */}
      {messengerState.open && (
        <MessengerModal
          db={db}
          initialScope={messengerState.scope}
          currentDesignId={messengerState.designId}
          currentBatchId={messengerState.batchId}
          onClose={() => setMessengerState((s) => ({ ...s, open: false }))}
          onCopyText={copyToClipboard}
          onMarkSent={handleMarkSent}
        />
      )}

      {customerDrawer && (
        <CustomerHistoryDrawer
          customerName={customerDrawer}
          db={db}
          onClose={() => setCustomerDrawer(null)}
          onUpdateOrder={handleUpdateOrder}
        />
      )}

      {newDesignOpen && (
        <NewDesignModal
          onClose={() => setNewDesignOpen(false)}
          onCreate={handleCreateDesign}
        />
      )}

      {backupOpen && (
        <ImportExportModal
          db={db}
          dataPath={dataPath}
          onClose={() => setBackupOpen(false)}
          onImportOrders={(orders) =>
            persist((prev) => ({ ...prev, orders: [...orders, ...prev.orders] }))
          }
          onReplaceDB={(next) => persist(() => next)}
          onNotify={showToast}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Check size={15} aria-hidden="true" style={{ color: "var(--accent)" }} />
          <span>{toast.msg}</span>
          {toast.undo && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => toast.undo?.()}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
