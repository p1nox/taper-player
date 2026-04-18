import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { loadIndex, LoadedIndex } from "./index";
import type { Show } from "./types";

export interface RefreshResult {
  source: LoadedIndex["source"];
  prior: { count: number; generatedAt: string };
  next: { count: number; generatedAt: string };
  added: number;
  removed: number;
  updated: number;
  durationMs: number;
}

export type RefreshState =
  | { phase: "idle" }
  | { phase: "running"; stage: string; detail?: string }
  | { phase: "done"; result: RefreshResult }
  | { phase: "error"; error: string };

interface IndexContextValue {
  index: LoadedIndex | null;
  status: string;
  detail: string | undefined;
  error: string | null;
  refreshing: boolean;
  refresh: () => void;
  refreshState: RefreshState;
  dismissRefresh: () => void;
}

const IndexCtx = createContext<IndexContextValue | null>(null);

export function useIndex(): IndexContextValue {
  const s = useContext(IndexCtx);
  if (!s) throw new Error("useIndex used outside IndexProvider");
  return s;
}

const STAGE_LABELS: Record<string, string> = {
  cache: "Using cached index",
  github: "Fetching index from GitHub",
  ia: "Loading from Internet Archive",
};

function diffShows(prior: Show[], next: Show[]): { added: number; removed: number; updated: number } {
  const priorMap = new Map(prior.map((s) => [s.id, s]));
  const nextMap = new Map(next.map((s) => [s.id, s]));
  let added = 0;
  let removed = 0;
  let updated = 0;
  for (const [id, s] of nextMap) {
    const p = priorMap.get(id);
    if (!p) added++;
    else if (JSON.stringify(p) !== JSON.stringify(s)) updated++;
  }
  for (const id of priorMap.keys()) if (!nextMap.has(id)) removed++;
  return { added, removed, updated };
}

export function IndexProvider({ children }: { children: ReactNode }) {
  const [index, setIndex] = useState<LoadedIndex | null>(null);
  const [status, setStatus] = useState<string>("Loading index…");
  const [detail, setDetail] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [refreshState, setRefreshState] = useState<RefreshState>({ phase: "idle" });

  useEffect(() => {
    setError(null);
    loadIndex({
      onProgress: (stage, d) => {
        setStatus(STAGE_LABELS[stage] ?? stage);
        setDetail(d);
      },
    })
      .then((next) => {
        setIndex(next);
        setStatus("Ready");
        setDetail(undefined);
      })
      .catch((e) => setError(String(e)));
  }, []);

  const refresh = useCallback(() => {
    if (refreshState.phase === "running") return;
    const startedAt = performance.now();
    const priorIndex = index;
    setRefreshState({ phase: "running", stage: "Starting refresh…" });
    setError(null);
    loadIndex({
      forceRefresh: true,
      onProgress: (stage, d) => {
        const label = STAGE_LABELS[stage] ?? stage;
        setStatus(label);
        setDetail(d);
        setRefreshState({ phase: "running", stage: label, detail: d });
      },
    })
      .then((next) => {
        setIndex(next);
        setStatus("Ready");
        setDetail(undefined);
        const diff = priorIndex
          ? diffShows(priorIndex.shows, next.shows)
          : { added: next.shows.length, removed: 0, updated: 0 };
        const result: RefreshResult = {
          source: next.source,
          prior: priorIndex
            ? { count: priorIndex.shows.length, generatedAt: priorIndex.meta.generatedAt }
            : { count: 0, generatedAt: "" },
          next: { count: next.shows.length, generatedAt: next.meta.generatedAt },
          ...diff,
          durationMs: performance.now() - startedAt,
        };
        setRefreshState({ phase: "done", result });
      })
      .catch((e) => {
        const msg = String(e);
        setError(msg);
        setRefreshState({ phase: "error", error: msg });
      });
  }, [index, refreshState.phase]);

  const dismissRefresh = useCallback(() => {
    setRefreshState({ phase: "idle" });
  }, []);

  const refreshing = refreshState.phase === "running";

  return (
    <IndexCtx.Provider
      value={{
        index,
        status,
        detail,
        error,
        refreshing,
        refresh,
        refreshState,
        dismissRefresh,
      }}
    >
      {children}
    </IndexCtx.Provider>
  );
}
