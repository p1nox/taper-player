import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { AudioEngine, EngineState } from "./engine";

interface PlayerApi {
  state: EngineState;
  engine: AudioEngine;
}

const PlayerCtx = createContext<PlayerApi | null>(null);

export function usePlayer(): PlayerApi {
  const p = useContext(PlayerCtx);
  if (!p) throw new Error("usePlayer used outside PlayerProvider");
  return p;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const engineRef = useRef<AudioEngine | null>(null);
  if (!engineRef.current) engineRef.current = new AudioEngine();
  const engine = engineRef.current;

  const subscribe = useMemo(() => engine.subscribe.bind(engine), [engine]);
  const getSnapshot = useMemo(() => engine.getState.bind(engine), [engine]);
  const state = useSyncExternalStore(subscribe, getSnapshot);

  useEffect(() => {
    return () => engine.dispose();
  }, [engine]);

  const value = useMemo<PlayerApi>(() => ({ state, engine }), [state, engine]);
  return <PlayerCtx.Provider value={value}>{children}</PlayerCtx.Provider>;
}

export type { EngineState, EngineTrack, PlaybackContext, RepeatMode } from "./engine";
