import { useEffect, useMemo, useState } from "react";
import { formatBytes, formatDuration } from "../browse/helpers";
import { iaMetadata, normalizeMetadata } from "../data/ia";
import { useIndex } from "../data/IndexContext";
import type {
  PreferredFormat,
  ShowDetail,
  TrackFile,
} from "../data/types";
import { HeartButton } from "../likes/HeartButton";
import { useLikes } from "../likes/LikesContext";
import {
  EngineTrack,
  PlaybackContext,
  usePlayer,
} from "../player/PlayerContext";
import { Cover } from "../ui/Cover";

interface Props {
  showId: string;
  onBack: () => void;
}

function toEngineTracks(
  detail: ShowDetail,
  format: PreferredFormat,
): EngineTrack[] {
  const source: TrackFile[] =
    format === "flac" && detail.hasFlac ? detail.flac : detail.mp3;
  return source.map((t, i) => ({
    id: `${detail.id}::${i}`,
    url: t.url,
    title: t.title,
    artist: detail.creator ?? "Unknown",
    duration: t.lengthSec,
  }));
}

export function ShowView({ showId, onBack }: Props) {
  const { index } = useIndex();
  const { state, engine } = usePlayer();
  const { isShowLiked, toggleShow, isTrackLiked, toggleTrack } = useLikes();
  const [detail, setDetail] = useState<ShowDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [format, setFormat] = useState<PreferredFormat>("mp3");

  const indexShow = useMemo(
    () => index?.shows.find((s) => s.id === showId) ?? null,
    [index, showId],
  );

  useEffect(() => {
    let active = true;
    setDetail(null);
    setError(null);
    iaMetadata(showId)
      .then((r) => {
        if (!active) return;
        setDetail(normalizeMetadata(showId, r));
      })
      .catch((e) => {
        if (!active) return;
        setError(String(e));
      });
    return () => {
      active = false;
    };
  }, [showId]);

  const tracks = detail
    ? format === "flac" && detail.hasFlac
      ? detail.flac
      : detail.mp3
    : [];

  const context: PlaybackContext | null = detail
    ? { showId: detail.id, showTitle: detail.title }
    : null;

  const currentlyPlayingThisShow = state.context?.showId === showId;
  const currentTrackIndex = currentlyPlayingThisShow ? state.currentIndex : -1;

  const playAll = () => {
    if (!detail || !context) return;
    engine.playShow(context, toEngineTracks(detail, format));
  };

  const playTrack = (i: number) => {
    if (!detail || !context) return;
    engine.playTrackInShow(context, toEngineTracks(detail, format), i);
  };

  const title = detail?.title ?? indexShow?.title ?? showId;
  const creator = detail?.creator ?? indexShow?.creator ?? null;
  const date = detail?.date ?? indexShow?.date ?? null;
  const venue = detail?.venue ?? indexShow?.venue ?? null;

  return (
    <div className="show-view">
      <header className="show-view__header">
        <Cover
          className="show-view__cover"
          showId={showId}
          placeholderSize={96}
        />
        <div className="show-view__header-text">
          <div className="show-view__kind">Show</div>
          <h1 className="show-view__title">{title}</h1>
          <div className="show-view__meta">
            {creator && <span className="show-view__creator">{creator}</span>}
            {date && <span className="show-view__dot">·</span>}
            {date && <span>{date}</span>}
            {venue && <span className="show-view__dot">·</span>}
            {venue && <span>{venue}</span>}
            {detail && (
              <>
                <span className="show-view__dot">·</span>
                <span>
                  {tracks.length} tracks
                  {tracks.length > 0 && totalDuration(tracks) > 0 && (
                    <>, {formatDuration(totalDuration(tracks))}</>
                  )}
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="show-view__actions">
        <button
          type="button"
          className="show-view__play"
          disabled={!detail || tracks.length === 0}
          onClick={() => {
            if (currentlyPlayingThisShow && state.isPlaying) engine.pause();
            else if (currentlyPlayingThisShow) engine.play();
            else playAll();
          }}
          aria-label={state.isPlaying && currentlyPlayingThisShow ? "Pause" : "Play"}
        >
          {state.isPlaying && currentlyPlayingThisShow ? (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <rect x="6" y="4" width="4.5" height="16" fill="#000" />
              <rect x="13.5" y="4" width="4.5" height="16" fill="#000" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <path d="M7 4l13 8-13 8V4z" fill="#000" />
            </svg>
          )}
        </button>
        <HeartButton
          liked={isShowLiked(showId)}
          size="md"
          label={title}
          className="show-view__heart"
          onToggle={() => toggleShow(showId)}
        />
        <div className="show-view__format">
          <label>Format</label>
          <button
            type="button"
            className="sp-chip"
            aria-pressed={format === "mp3"}
            onClick={() => setFormat("mp3")}
          >
            MP3
          </button>
          <button
            type="button"
            className="sp-chip"
            aria-pressed={format === "flac"}
            disabled={!detail?.hasFlac}
            title={detail?.hasFlac ? "Play FLAC derivative" : "FLAC not available"}
            onClick={() => setFormat("flac")}
          >
            FLAC
          </button>
        </div>
        <button type="button" className="sp-btn sp-btn--ghost" onClick={onBack}>
          Back
        </button>
      </div>

      <div className="show-view__body">
        <div className="show-view__tracks">
          {error && <div className="sp-empty">Error loading show: {error}</div>}
          {!detail && !error && (
            <div className="sp-empty">Loading tracklist…</div>
          )}
          {detail && tracks.length === 0 && (
            <div className="sp-empty">
              No {format.toUpperCase()} tracks available for this show.
            </div>
          )}
          {detail && tracks.length > 0 && (
            <table className="sp-tracklist">
              <thead>
                <tr>
                  <th className="sp-tracklist__num">#</th>
                  <th>Title</th>
                  <th className="sp-tracklist__duration">Duration</th>
                  <th className="sp-tracklist__heart-col" aria-label="Liked" />
                </tr>
              </thead>
              <tbody>
                {tracks.map((t, i) => {
                  const active = i === currentTrackIndex;
                  const liked = isTrackLiked(showId, t.name);
                  return (
                    <tr
                      key={t.name}
                      className={`sp-tracklist__row ${active ? "sp-tracklist__row--active" : ""}`}
                      onDoubleClick={() => playTrack(i)}
                    >
                      <td className="sp-tracklist__num">
                        <span className="sp-tracklist__num-label">
                          {active && state.isPlaying ? "▶" : t.trackNumber ?? i + 1}
                        </span>
                        <button
                          type="button"
                          className="sp-tracklist__play"
                          aria-label={`Play ${t.title}`}
                          onClick={() => playTrack(i)}
                        >
                          <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden>
                            <path d="M7 4l13 8-13 8V4z" fill="currentColor" />
                          </svg>
                        </button>
                      </td>
                      <td>
                        <div className="sp-tracklist__title">{t.title}</div>
                      </td>
                      <td className="sp-tracklist__duration">
                        {formatDuration(t.lengthSec)}
                      </td>
                      <td className="sp-tracklist__heart-col">
                        <HeartButton
                          liked={liked}
                          size="sm"
                          label={t.title}
                          onToggle={() =>
                            toggleTrack({
                              showId,
                              showTitle: title,
                              creator,
                              date,
                              name: t.name,
                              title: t.title,
                              trackNumber: t.trackNumber,
                              format: t.format === "flac" ? "flac" : "mp3",
                              url: t.url,
                              lengthSec: t.lengthSec,
                            })
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <aside className="show-view__sidebar">
          <h4>Artist</h4>
          <p>{creator ?? "—"}</p>
          <h4>Date</h4>
          <p>{date ?? "—"}</p>
          <h4>Venue</h4>
          <p>{venue ?? "—"}</p>
          {detail?.taper && (
            <>
              <h4>Taper</h4>
              <p>{detail.taper}</p>
            </>
          )}
          {detail?.source && (
            <>
              <h4>Source</h4>
              <p>{detail.source}</p>
            </>
          )}
          {detail?.lineage && (
            <>
              <h4>Lineage</h4>
              <p>{detail.lineage}</p>
            </>
          )}
          {detail?.notes && (
            <>
              <h4>Notes</h4>
              <p>{detail.notes}</p>
            </>
          )}
          {detail?.description && (
            <>
              <h4>About</h4>
              <p className="show-view__description">{detail.description}</p>
            </>
          )}
          {detail && detail.topics.length > 0 && (
            <>
              <h4>Topics</h4>
              <div className="show-view__topics">
                {detail.topics.map((t) => (
                  <span key={t} className="sp-chip sp-chip--sm sp-chip--static">
                    {t}
                  </span>
                ))}
              </div>
            </>
          )}
          {detail?.itemSizeBytes != null && (
            <>
              <h4>Item size</h4>
              <p>{formatBytes(detail.itemSizeBytes)}</p>
            </>
          )}
          <h4>Archive.org</h4>
          <p>
            <a
              href={`https://archive.org/details/${showId}`}
              target="_blank"
              rel="noreferrer"
            >
              {showId}
            </a>
          </p>
        </aside>
      </div>
    </div>
  );
}

function totalDuration(tracks: TrackFile[]): number {
  let t = 0;
  for (const tr of tracks) if (tr.lengthSec) t += tr.lengthSec;
  return t;
}
