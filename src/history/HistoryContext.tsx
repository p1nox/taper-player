import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePlayer } from "../player/PlayerContext";

export interface HistoryEntry {
  key: string;
  showId: string;
  showTitle: string;
  title: string;
  artist: string;
  url: string;
  lengthSec: number | null;
  playedAt: number;
}

interface HistoryApi {
  entries: HistoryEntry[];
  clear: () => void;
}

const STORAGE_KEY = "taper-player:history";
const MAX_ENTRIES = 100;
const HistoryCtx = createContext<HistoryApi | null>(null);

export function useHistory(): HistoryApi {
  const ctx = useContext(HistoryCtx);
  if (!ctx) throw new Error("useHistory must be used inside HistoryProvider");
  return ctx;
}

export function historyKey(showId: string, title: string): string {
  return `${showId}::${title}`;
}

function readStored(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { entries?: HistoryEntry[] };
    if (!Array.isArray(parsed.entries)) return [];
    return parsed.entries.slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function HistoryProvider({ children }: { children: ReactNode }) {
  const { engine } = usePlayer();
  const [entries, setEntries] = useState<HistoryEntry[]>(() => readStored());
  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    return engine.subscribe(() => {
      const s = engine.getState();
      if (s.currentIndex < 0 || !s.context) return;
      const track = s.queue[s.currentIndex];
      if (!track) return;
      const key = historyKey(s.context.showId, track.title);
      if (lastKeyRef.current === key) return;
      lastKeyRef.current = key;
      const entry: HistoryEntry = {
        key,
        showId: s.context.showId,
        showTitle: s.context.showTitle,
        title: track.title,
        artist: track.artist,
        url: track.url,
        lengthSec: track.duration,
        playedAt: Date.now(),
      };
      setEntries((prev) => {
        const filtered = prev.filter((e) => e.key !== key);
        return [entry, ...filtered].slice(0, MAX_ENTRIES);
      });
    });
  }, [engine]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ entries }));
    } catch {
      // best-effort
    }
  }, [entries]);

  const clear = useCallback(() => {
    lastKeyRef.current = null;
    setEntries([]);
  }, []);

  const value = useMemo<HistoryApi>(
    () => ({ entries, clear }),
    [entries, clear],
  );

  return <HistoryCtx.Provider value={value}>{children}</HistoryCtx.Provider>;
}
