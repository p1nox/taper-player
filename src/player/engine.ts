export interface EngineTrack {
  id: string;
  url: string;
  title: string;
  artist: string;
  duration: number | null;
}

export interface PlaybackContext {
  showId: string;
  showTitle: string;
}

export type RepeatMode = "off" | "one" | "all";

export interface EngineState {
  queue: EngineTrack[];
  currentIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  positionSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;
  context: PlaybackContext | null;
}

const INITIAL: EngineState = {
  queue: [],
  currentIndex: -1,
  isPlaying: false,
  isBuffering: false,
  positionSec: 0,
  durationSec: 0,
  volume: 1,
  muted: false,
  shuffle: false,
  repeat: "off",
  error: null,
  context: null,
};

export class AudioEngine {
  private audio: HTMLAudioElement;
  private state: EngineState = INITIAL;
  private listeners = new Set<() => void>();

  constructor() {
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.audio.crossOrigin = "anonymous";

    this.audio.addEventListener("play", () => this.set({ isPlaying: true, error: null }));
    this.audio.addEventListener("pause", () => this.set({ isPlaying: false }));
    this.audio.addEventListener("waiting", () => this.set({ isBuffering: true }));
    this.audio.addEventListener("playing", () => this.set({ isBuffering: false }));
    this.audio.addEventListener("canplay", () => this.set({ isBuffering: false }));
    this.audio.addEventListener("timeupdate", () => {
      this.set({ positionSec: this.audio.currentTime });
    });
    this.audio.addEventListener("durationchange", () => {
      const d = this.audio.duration;
      if (Number.isFinite(d) && d > 0) this.set({ durationSec: d });
    });
    this.audio.addEventListener("ended", () => this.onEnded());
    this.audio.addEventListener("error", () => {
      this.set({ isPlaying: false, isBuffering: false, error: "Playback error" });
    });
    this.audio.addEventListener("volumechange", () => {
      this.set({ volume: this.audio.volume, muted: this.audio.muted });
    });
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  getState(): EngineState {
    return this.state;
  }

  private set(partial: Partial<EngineState>): void {
    const next = { ...this.state, ...partial };
    if (shallowEqual(this.state, next)) return;
    this.state = next;
    for (const l of this.listeners) l();
  }

  playShow(context: PlaybackContext, tracks: EngineTrack[]): void {
    if (tracks.length === 0) return;
    this.set({
      queue: tracks,
      context,
      currentIndex: -1,
      error: null,
    });
    this.loadAndPlay(0);
  }

  playTrackInShow(
    context: PlaybackContext,
    tracks: EngineTrack[],
    startIndex: number,
  ): void {
    if (tracks.length === 0) return;
    const idx = Math.max(0, Math.min(startIndex, tracks.length - 1));
    this.set({ queue: tracks, context, currentIndex: -1, error: null });
    this.loadAndPlay(idx);
  }

  queueShow(context: PlaybackContext, tracks: EngineTrack[]): void {
    if (tracks.length === 0) return;
    const { queue, currentIndex, context: currentContext } = this.state;
    const newQueue = [...queue, ...tracks];
    const wasEmpty = currentIndex < 0;
    this.set({
      queue: newQueue,
      context: currentContext ?? context,
    });
    if (wasEmpty) this.loadAndPlay(queue.length);
  }

  toggle(): void {
    if (this.state.currentIndex < 0) return;
    if (this.state.isPlaying) this.audio.pause();
    else void this.audio.play();
  }

  play(): void {
    if (this.state.currentIndex < 0) return;
    void this.audio.play();
  }

  pause(): void {
    this.audio.pause();
  }

  next(): void {
    const { queue, currentIndex, shuffle, repeat } = this.state;
    if (currentIndex < 0 || queue.length === 0) return;
    let target: number;
    if (shuffle && queue.length > 1) {
      do {
        target = Math.floor(Math.random() * queue.length);
      } while (target === currentIndex);
    } else {
      target = currentIndex + 1;
      if (target >= queue.length) {
        if (repeat === "all") target = 0;
        else {
          this.audio.pause();
          this.audio.currentTime = 0;
          return;
        }
      }
    }
    this.loadAndPlay(target);
  }

  previous(): void {
    if (this.state.currentIndex < 0) return;
    if (this.audio.currentTime > 3) {
      this.audio.currentTime = 0;
      return;
    }
    const target = this.state.currentIndex - 1;
    if (target < 0) {
      this.audio.currentTime = 0;
      return;
    }
    this.loadAndPlay(target);
  }

  jumpTo(index: number): void {
    if (index < 0 || index >= this.state.queue.length) return;
    this.loadAndPlay(index);
  }

  seek(sec: number): void {
    if (!Number.isFinite(sec)) return;
    const clamped = Math.max(0, Math.min(sec, this.audio.duration || sec));
    this.audio.currentTime = clamped;
    this.set({ positionSec: clamped });
  }

  setVolume(v: number): void {
    const clamped = Math.max(0, Math.min(1, v));
    this.audio.volume = clamped;
    if (clamped > 0 && this.audio.muted) this.audio.muted = false;
  }

  toggleMute(): void {
    this.audio.muted = !this.audio.muted;
  }

  setShuffle(on: boolean): void {
    this.set({ shuffle: on });
  }

  setRepeat(r: RepeatMode): void {
    this.set({ repeat: r });
  }

  cycleRepeat(): void {
    const order: RepeatMode[] = ["off", "all", "one"];
    const i = order.indexOf(this.state.repeat);
    this.set({ repeat: order[(i + 1) % order.length] });
  }

  dispose(): void {
    this.audio.pause();
    this.audio.src = "";
    this.listeners.clear();
  }

  private loadAndPlay(index: number): void {
    const track = this.state.queue[index];
    if (!track) return;
    this.audio.src = track.url;
    this.set({
      currentIndex: index,
      durationSec: track.duration ?? 0,
      positionSec: 0,
      error: null,
      isBuffering: true,
    });
    void this.audio.play().catch(() => {
      this.set({ isBuffering: false });
    });
  }

  private onEnded(): void {
    if (this.state.repeat === "one") {
      this.audio.currentTime = 0;
      void this.audio.play();
      return;
    }
    this.next();
  }
}

function shallowEqual(a: EngineState, b: EngineState): boolean {
  const keys = Object.keys(a) as (keyof EngineState)[];
  for (const k of keys) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}
