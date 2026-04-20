import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PreferredFormat } from "../data/types";

export interface LikedTrack {
  key: string;
  showId: string;
  showTitle: string;
  creator: string | null;
  date: string | null;
  name: string;
  title: string;
  trackNumber: number | null;
  format: PreferredFormat;
  url: string;
  lengthSec: number | null;
  likedAt: number;
}

interface Snapshot {
  shows: Record<string, number>;
  tracks: Record<string, LikedTrack>;
}

interface LikesApi {
  likedShowIds: string[];
  likedTracks: LikedTrack[];
  isShowLiked: (showId: string) => boolean;
  isTrackLiked: (showId: string, trackName: string) => boolean;
  toggleShow: (showId: string) => void;
  toggleTrack: (track: Omit<LikedTrack, "key" | "likedAt">) => void;
}

const STORAGE_KEY = "taper-player:likes";
const LikesCtx = createContext<LikesApi | null>(null);

export function useLikes(): LikesApi {
  const ctx = useContext(LikesCtx);
  if (!ctx) throw new Error("useLikes must be used inside LikesProvider");
  return ctx;
}

export function trackKey(showId: string, trackName: string): string {
  return `${showId}::${trackName}`;
}

function readStored(): Snapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { shows: {}, tracks: {} };
    const parsed = JSON.parse(raw) as Partial<Snapshot>;
    return {
      shows: parsed.shows ?? {},
      tracks: parsed.tracks ?? {},
    };
  } catch {
    return { shows: {}, tracks: {} };
  }
}

export function LikesProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot>(() => readStored());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // best-effort
    }
  }, [snap]);

  const toggleShow = useCallback((showId: string) => {
    setSnap((prev) => {
      const shows = { ...prev.shows };
      if (shows[showId]) delete shows[showId];
      else shows[showId] = Date.now();
      return { ...prev, shows };
    });
  }, []);

  const toggleTrack = useCallback(
    (input: Omit<LikedTrack, "key" | "likedAt">) => {
      const key = trackKey(input.showId, input.name);
      setSnap((prev) => {
        const tracks = { ...prev.tracks };
        if (tracks[key]) delete tracks[key];
        else tracks[key] = { ...input, key, likedAt: Date.now() };
        return { ...prev, tracks };
      });
    },
    [],
  );

  const isShowLiked = useCallback(
    (showId: string) => Boolean(snap.shows[showId]),
    [snap.shows],
  );

  const isTrackLiked = useCallback(
    (showId: string, trackName: string) =>
      Boolean(snap.tracks[trackKey(showId, trackName)]),
    [snap.tracks],
  );

  const likedShowIds = useMemo(
    () =>
      Object.entries(snap.shows)
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => id),
    [snap.shows],
  );

  const likedTracks = useMemo(
    () =>
      Object.values(snap.tracks).sort((a, b) => b.likedAt - a.likedAt),
    [snap.tracks],
  );

  const value = useMemo<LikesApi>(
    () => ({
      likedShowIds,
      likedTracks,
      isShowLiked,
      isTrackLiked,
      toggleShow,
      toggleTrack,
    }),
    [likedShowIds, likedTracks, isShowLiked, isTrackLiked, toggleShow, toggleTrack],
  );

  return <LikesCtx.Provider value={value}>{children}</LikesCtx.Provider>;
}
