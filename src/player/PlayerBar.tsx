import { useCallback, useMemo, useRef, useState } from "react";
import { formatDuration } from "../browse/helpers";
import { Cover } from "../ui/Cover";
import { usePlayer } from "./PlayerContext";

interface Props {
  onOpenContext?: (showId: string) => void;
}

export function PlayerBar({ onOpenContext }: Props) {
  const { state, engine } = usePlayer();
  const current = state.currentIndex >= 0 ? state.queue[state.currentIndex] : null;
  const hasTrack = current != null;
  const ctx = state.context;
  const canOpen = !!ctx && !!onOpenContext;
  const openContext = () => {
    if (ctx && onOpenContext) onOpenContext(ctx.showId);
  };

  return (
    <footer className="player-bar">
      <div className="player-bar__track">
        {canOpen ? (
          <button
            type="button"
            className="player-bar__cover-btn"
            onClick={openContext}
            title={ctx?.showTitle}
            aria-label={`Open ${ctx?.showTitle ?? "show"}`}
          >
            <Cover
              className="player-bar__cover"
              showId={ctx?.showId ?? null}
              placeholderSize={24}
            />
          </button>
        ) : (
          <Cover
            className="player-bar__cover"
            showId={ctx?.showId ?? null}
            placeholderSize={24}
          />
        )}
        <div className="player-bar__meta">
          {hasTrack ? (
            <>
              {canOpen ? (
                <button
                  type="button"
                  className="player-bar__title player-bar__title--link"
                  onClick={openContext}
                  title={current.title}
                >
                  {current.title}
                </button>
              ) : (
                <div className="player-bar__title" title={current.title}>
                  {current.title}
                </div>
              )}
              <button
                className="player-bar__context"
                onClick={openContext}
                disabled={!canOpen}
                title={ctx?.showTitle}
              >
                <span className="player-bar__artist">{current.artist}</span>
                {ctx && (
                  <>
                    <span className="player-bar__dot">·</span>
                    <span className="player-bar__show">{ctx.showTitle}</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <div className="player-bar__title player-bar__title--empty">
                Not playing
              </div>
              <div className="player-bar__artist">
                Pick a show to start listening
              </div>
            </>
          )}
        </div>
      </div>

      <div className="player-bar__center">
        <div className="player-bar__transport">
          <IconButton
            label="Shuffle"
            pressed={state.shuffle}
            onClick={() => engine.setShuffle(!state.shuffle)}
            disabled={!hasTrack}
          >
            <ShuffleIcon />
          </IconButton>
          <IconButton
            label="Previous"
            onClick={() => engine.previous()}
            disabled={!hasTrack}
          >
            <PrevIcon />
          </IconButton>
          <button
            type="button"
            className="player-bar__play"
            onClick={() => engine.toggle()}
            disabled={!hasTrack}
            aria-label={state.isPlaying ? "Pause" : "Play"}
          >
            {state.isPlaying ? <PauseIcon /> : <PlayIcon />}
          </button>
          <IconButton
            label="Next"
            onClick={() => engine.next()}
            disabled={!hasTrack}
          >
            <NextIcon />
          </IconButton>
          <IconButton
            label={`Repeat: ${state.repeat}`}
            pressed={state.repeat !== "off"}
            onClick={() => engine.cycleRepeat()}
            disabled={!hasTrack}
          >
            {state.repeat === "one" ? <RepeatOneIcon /> : <RepeatIcon />}
          </IconButton>
        </div>
        <Scrubber
          position={state.positionSec}
          duration={state.durationSec || current?.duration || 0}
          disabled={!hasTrack}
          buffering={state.isBuffering}
          onSeek={(sec) => engine.seek(sec)}
        />
      </div>

      <div className="player-bar__right">
        <VolumeSlider
          volume={state.muted ? 0 : state.volume}
          muted={state.muted}
          onMute={() => engine.toggleMute()}
          onChange={(v) => engine.setVolume(v)}
        />
      </div>
    </footer>
  );
}

interface IconBtnProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: React.ReactNode;
}

function IconButton({ label, onClick, disabled, pressed, children }: IconBtnProps) {
  return (
    <button
      type="button"
      className="player-bar__icon"
      aria-label={label}
      title={label}
      aria-pressed={pressed ? "true" : undefined}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

interface ScrubberProps {
  position: number;
  duration: number;
  disabled: boolean;
  buffering: boolean;
  onSeek: (sec: number) => void;
}

function Scrubber({ position, duration, disabled, buffering, onSeek }: ScrubberProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hovering, setHovering] = useState(false);
  const [dragValue, setDragValue] = useState<number | null>(null);

  const displayed = dragValue ?? position;
  const pct = duration > 0 ? Math.min(100, (displayed / duration) * 100) : 0;

  const posFromEvent = useCallback(
    (clientX: number): number => {
      const el = ref.current;
      if (!el || duration <= 0) return 0;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return ratio * duration;
    },
    [duration],
  );

  const startDrag = (startX: number) => {
    if (disabled) return;
    setDragValue(posFromEvent(startX));
    const onMove = (ev: PointerEvent) => setDragValue(posFromEvent(ev.clientX));
    const onUp = (ev: PointerEvent) => {
      const final = posFromEvent(ev.clientX);
      setDragValue(null);
      onSeek(final);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div
      className={`player-bar__scrub ${disabled ? "player-bar__scrub--disabled" : ""}`}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <span className="player-bar__time">{formatDuration(displayed)}</span>
      <div
        ref={ref}
        className="player-bar__track-rail"
        onPointerDown={(e) => startDrag(e.clientX)}
      >
        <div className="player-bar__track-fill" style={{ width: `${pct}%` }} />
        {(hovering || dragValue != null) && !disabled && (
          <div className="player-bar__track-handle" style={{ left: `${pct}%` }} />
        )}
        {buffering && <div className="player-bar__buffering" />}
      </div>
      <span className="player-bar__time">
        {duration > 0 ? formatDuration(duration) : "--:--"}
      </span>
    </div>
  );
}

interface VolumeProps {
  volume: number;
  muted: boolean;
  onChange: (v: number) => void;
  onMute: () => void;
}

function VolumeSlider({ volume, muted, onChange, onMute }: VolumeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const icon = useMemo(() => {
    if (muted || volume === 0) return <VolumeMuteIcon />;
    if (volume < 0.4) return <VolumeLowIcon />;
    if (volume < 0.75) return <VolumeMidIcon />;
    return <VolumeHighIcon />;
  }, [volume, muted]);

  const fromEvent = (clientX: number): number => {
    const el = ref.current;
    if (!el) return volume;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const startDrag = (startX: number) => {
    onChange(fromEvent(startX));
    const onMove = (ev: PointerEvent) => onChange(fromEvent(ev.clientX));
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const pct = muted ? 0 : volume * 100;
  return (
    <div className="player-bar__volume">
      <button
        type="button"
        className="player-bar__icon"
        onClick={onMute}
        aria-label={muted ? "Unmute" : "Mute"}
      >
        {icon}
      </button>
      <div
        ref={ref}
        className="player-bar__volume-rail"
        onPointerDown={(e) => startDrag(e.clientX)}
      >
        <div className="player-bar__volume-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* Icons — inline SVG so no image deps */

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path d="M6 4l14 8-14 8V4z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <rect x="6" y="4" width="4.5" height="16" fill="currentColor" />
      <rect x="13.5" y="4" width="4.5" height="16" fill="currentColor" />
    </svg>
  );
}

function PrevIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path d="M6 5h2v14H6zM20 5v14l-11-7z" fill="currentColor" />
    </svg>
  );
}

function NextIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path d="M16 5h2v14h-2zM4 5v14l11-7z" fill="currentColor" />
    </svg>
  );
}

function ShuffleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M16 3h5v5" />
      <path d="M4 20l16-16" />
      <path d="M21 16v5h-5" />
      <path d="M15 15l5 5" />
      <path d="M4 4l5 5" />
    </svg>
  );
}

function RepeatIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M17 2l4 4-4 4" />
      <path d="M3 11v-1a4 4 0 014-4h14" />
      <path d="M7 22l-4-4 4-4" />
      <path d="M21 13v1a4 4 0 01-4 4H3" />
    </svg>
  );
}

function RepeatOneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M17 2l4 4-4 4" />
      <path d="M3 11v-1a4 4 0 014-4h14" />
      <path d="M7 22l-4-4 4-4" />
      <path d="M21 13v1a4 4 0 01-4 4H3" />
      <text x="12" y="15" fontSize="7" fill="currentColor" stroke="none" textAnchor="middle" fontFamily="system-ui">1</text>
    </svg>
  );
}

function VolumeHighIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
      <path d="M15.54 8.46a5 5 0 010 7.07" />
      <path d="M19.07 4.93a10 10 0 010 14.14" />
    </svg>
  );
}

function VolumeMidIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
      <path d="M15.54 8.46a5 5 0 010 7.07" />
    </svg>
  );
}

function VolumeLowIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function VolumeMuteIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
      <line x1="23" y1="9" x2="17" y2="15" />
      <line x1="17" y1="9" x2="23" y2="15" />
    </svg>
  );
}
