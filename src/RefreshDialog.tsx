import { useEffect } from "react";
import { useIndex, type RefreshResult } from "./data/IndexContext";

export function RefreshDialog() {
  const { refreshState, dismissRefresh } = useIndex();
  const isRunning = refreshState.phase === "running";

  useEffect(() => {
    if (refreshState.phase === "idle" || isRunning) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismissRefresh();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [refreshState.phase, isRunning, dismissRefresh]);

  if (refreshState.phase === "idle") return null;

  const onOverlayClick = () => {
    if (!isRunning) dismissRefresh();
  };

  return (
    <div className="refresh-overlay" role="dialog" aria-modal="true" onClick={onOverlayClick}>
      <div className="refresh-dialog" onClick={(e) => e.stopPropagation()}>
        {!isRunning && (
          <button
            type="button"
            className="refresh-dialog__close"
            aria-label="Close"
            onClick={dismissRefresh}
          >
            ×
          </button>
        )}
        <h2 className="refresh-dialog__title">
          {refreshState.phase === "running" && "Refreshing collection"}
          {refreshState.phase === "done" && "Collection refreshed"}
          {refreshState.phase === "error" && "Refresh failed"}
        </h2>

        {refreshState.phase === "running" && (
          <div className="refresh-dialog__running">
            <div className="refresh-dialog__spinner" aria-hidden />
            <div className="refresh-dialog__stage">{refreshState.stage}</div>
            {refreshState.detail && (
              <div className="refresh-dialog__detail">{refreshState.detail}</div>
            )}
          </div>
        )}

        {refreshState.phase === "done" && <RefreshSummary result={refreshState.result} />}

        {refreshState.phase === "error" && (
          <>
            <p className="refresh-dialog__error">{refreshState.error}</p>
            <div className="refresh-dialog__actions">
              <button
                type="button"
                className="refresh-dialog__ok"
                onClick={dismissRefresh}
              >
                Dismiss
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const SOURCE_LABELS: Record<RefreshResult["source"], string> = {
  github: "GitHub mirror",
  ia: "Internet Archive (live)",
  localStorage: "Local cache",
};

function RefreshSummary({ result }: { result: RefreshResult }) {
  const totalDelta = result.next.count - result.prior.count;
  const noChanges =
    result.added === 0 &&
    result.removed === 0 &&
    result.updated === 0 &&
    result.prior.count > 0;
  return (
    <div className="refresh-dialog__summary">
      {noChanges && (
        <p className="refresh-dialog__nochange">
          Already up to date — no new or modified shows.
        </p>
      )}
      <dl className="refresh-dialog__stats">
        <div className="refresh-dialog__row">
          <dt>Source</dt>
          <dd>{SOURCE_LABELS[result.source] ?? result.source}</dd>
        </div>
        <div className="refresh-dialog__row">
          <dt>Total shows</dt>
          <dd>
            {result.next.count.toLocaleString()}
            {totalDelta !== 0 && (
              <span
                className={`refresh-dialog__delta ${totalDelta > 0 ? "is-pos" : "is-neg"}`}
              >
                {totalDelta > 0 ? `+${totalDelta}` : totalDelta}
              </span>
            )}
          </dd>
        </div>
        <div className="refresh-dialog__row">
          <dt>New</dt>
          <dd>{result.added.toLocaleString()}</dd>
        </div>
        <div className="refresh-dialog__row">
          <dt>Updated</dt>
          <dd>{result.updated.toLocaleString()}</dd>
        </div>
        <div className="refresh-dialog__row">
          <dt>Removed</dt>
          <dd>{result.removed.toLocaleString()}</dd>
        </div>
        <div className="refresh-dialog__row">
          <dt>Index version</dt>
          <dd>
            {result.prior.generatedAt ? result.prior.generatedAt.slice(0, 10) : "—"}
            {" → "}
            {result.next.generatedAt.slice(0, 10)}
          </dd>
        </div>
        <div className="refresh-dialog__row">
          <dt>Duration</dt>
          <dd>{formatDuration(result.durationMs)}</dd>
        </div>
      </dl>
    </div>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}
