import { useMemo, useState } from "react";
import { Check, Copy, Send, X } from "lucide-react";
import {
  MessengerFormat,
  MessengerScope,
  OrderDeskDB,
} from "../../shared/types";
import { generateMessengerText } from "../../shared/domain";
import { useDialogA11y } from "./DrawersAndModals";

interface MessengerModalProps {
  db: OrderDeskDB;
  initialScope: MessengerScope;
  currentDesignId?: string;
  currentBatchId?: string;
  onClose: () => void;
  onCopyText: (text: string) => Promise<void>;
  onMarkSent: (payload: {
    scopeLabel: string;
    format: MessengerFormat;
    unsentOnly: boolean;
    designIds: string[];
    orderIds: string[];
    totalPieces: number;
    text: string;
  }) => void;
}

export function MessengerModal({
  db,
  initialScope,
  currentDesignId,
  currentBatchId,
  onClose,
  onCopyText,
  onMarkSent,
}: MessengerModalProps) {
  useDialogA11y(onClose);
  const canUseCurrentBatch = Boolean(currentDesignId && currentBatchId);
  const [scope, setScope] = useState<MessengerScope>(
    initialScope === "current-batch" && !canUseCurrentBatch ? "all-unsent" : initialScope
  );
  const [format, setFormat] = useState<MessengerFormat>("detailed");
  const [unsentOnly, setUnsentOnly] = useState(true);
  const [selectedDesignIds, setSelectedDesignIds] = useState<string[]>(() =>
    currentDesignId ? [currentDesignId] : db.designs.map((d) => d.id)
  );
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () =>
      generateMessengerText(db, {
        scope,
        format,
        unsentOnly: scope === "all-unsent" ? true : unsentOnly,
        currentDesignId,
        currentBatchId,
        selectedDesignIds,
      }),
    [db, scope, format, unsentOnly, currentDesignId, currentBatchId, selectedDesignIds]
  );

  function toggleDesign(id: string) {
    setSelectedDesignIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleCopy() {
    await onCopyText(result.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleCopyAndMarkSent() {
    if (result.includedOrderIds.length === 0) return;
    await onCopyText(result.text);
    onMarkSent({
      scopeLabel: result.scopeLabel,
      format,
      unsentOnly: scope === "all-unsent" ? true : unsentOnly,
      designIds: result.includedDesignIds,
      orderIds: result.includedOrderIds,
      totalPieces: result.totalPieces,
      text: result.text,
    });
    onClose();
  }

  function handleMarkSentOnly() {
    if (result.includedOrderIds.length === 0) return;
    onMarkSent({
      scopeLabel: result.scopeLabel,
      format,
      unsentOnly: scope === "all-unsent" ? true : unsentOnly,
      designIds: result.includedDesignIds,
      orderIds: result.includedOrderIds,
      totalPieces: result.totalPieces,
      text: result.text,
    });
    onClose();
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="messenger-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="messenger-modal-title">Copy for Messenger</h3>
            <span className="sub-note">
              Clean plain-text order slip ready to paste straight to Facebook Messenger.
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Scope Selector */}
        <div className="field">
          <label>Scope</label>
          <div className="pill-group" role="group" aria-label="Select scope">
            {canUseCurrentBatch && (
              <button
                type="button"
                className={`choice-pill ${scope === "current-batch" ? "selected" : ""}`}
                aria-pressed={scope === "current-batch"}
                onClick={() => setScope("current-batch")}
              >
                Current Design Batch
              </button>
            )}
            <button
              type="button"
              className={`choice-pill ${scope === "selected-designs" ? "selected" : ""}`}
              aria-pressed={scope === "selected-designs"}
              onClick={() => setScope("selected-designs")}
            >
              Selected Designs
            </button>
            <button
              type="button"
              className={`choice-pill ${scope === "all-unsent" ? "selected" : ""}`}
              aria-pressed={scope === "all-unsent"}
              onClick={() => setScope("all-unsent")}
            >
              All Unsent Orders
            </button>
          </div>
        </div>

        {scope === "selected-designs" && (
          <div className="field">
            <label>Choose Designs (Active Batches)</label>
            <div className="pill-group" role="group" aria-label="Choose designs">
              {db.designs.map((d) => {
                const selected = selectedDesignIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    className={`choice-pill ${selected ? "selected" : ""}`}
                    aria-pressed={selected}
                    onClick={() => toggleDesign(d.id)}
                  >
                    {d.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Format & Unsent Toggles */}
        <div className="entry-row" style={{ justifyContent: "space-between" }}>
          <div className="field">
            <label>Message Format</label>
            <div className="pill-group" role="group" aria-label="Message format">
              <button
                type="button"
                className={`choice-pill ${format === "compact" ? "selected" : ""}`}
                aria-pressed={format === "compact"}
                onClick={() => setFormat("compact")}
              >
                Compact Summary (Boss View)
              </button>
              <button
                type="button"
                className={`choice-pill ${format === "detailed" ? "selected" : ""}`}
                aria-pressed={format === "detailed"}
                onClick={() => setFormat("detailed")}
              >
                Detailed with Names
              </button>
            </div>
          </div>

          <div className="field">
            <label>Duplicate Protection</label>
            <div className="pill-group" role="group" aria-label="Duplicate protection">
              <button
                type="button"
                className={`choice-pill ${
                  scope === "all-unsent" || unsentOnly ? "selected" : ""
                }`}
                aria-pressed={scope === "all-unsent" || unsentOnly}
                onClick={() => setUnsentOnly(true)}
              >
                Unsent Only
              </button>
              <button
                type="button"
                className={`choice-pill ${
                  scope !== "all-unsent" && !unsentOnly ? "selected" : ""
                }`}
                aria-pressed={scope !== "all-unsent" && !unsentOnly}
                disabled={scope === "all-unsent"}
                onClick={() => setUnsentOnly(false)}
              >
                Full Batch
              </button>
            </div>
          </div>
        </div>

        {/* Preview Box */}
        <div className="field">
          <label>
            Messenger Preview · {result.includedOrderIds.length} orders ({result.totalPieces} pcs)
          </label>
          <pre className="messenger-preview">{result.text}</pre>
        </div>

        {/* Actions */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleMarkSentOnly}
            disabled={result.includedOrderIds.length === 0}
          >
            <Send size={14} /> Mark Sent Only
          </button>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-ghost" onClick={handleCopy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Copied!" : "Copy to Clipboard"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={handleCopyAndMarkSent}
              disabled={result.includedOrderIds.length === 0}
            >
              <Send size={14} /> Copy &amp; Mark Sent to Boss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
