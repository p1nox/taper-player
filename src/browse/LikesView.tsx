import { useMemo, useState } from "react";
import { useIndex } from "../data/IndexContext";
import type { Show } from "../data/types";
import { HeartButton } from "../likes/HeartButton";
import { useLikes } from "../likes/LikesContext";
import { useNav } from "../nav";
import { usePlayer } from "../player/PlayerContext";
import { playShowFromIndex } from "../player/playShow";
import { formatDuration } from "./helpers";
import { ShowList } from "./ShowList";

type Mode = "albums" | "songs";

export function LikesView() {
  const { index } = useIndex();
  const { goToShow } = useNav();
  const { engine, state } = usePlayer();
  const { likedShowIds, likedTracks, toggleTrack } = useLikes();
  const [mode, setMode] = useState<Mode>("albums");

  const likedShows = useMemo<Show[]>(() => {
    if (!index) return [];
    const ids = new Set(likedShowIds);
    const byId = new Map(index.shows.map((s) => [s.id, s]));
    return likedShowIds
      .map((id) => byId.get(id))
      .filter((s): s is Show => !!s && ids.has(s.id));
  }, [index, likedShowIds]);

  if (!index) return null;

  const onPlayShow = (show: Show) => {
    goToShow(show.id);
    void playShowFromIndex(engine, show);
  };

  const onPlayTrack = (key: string) => {
    const track = likedTracks.find((t) => t.key === key);
    if (!track) return;
    engine.playShow(
      { showId: track.showId, showTitle: track.showTitle },
      [
        {
          id: `${track.showId}::liked::${track.name}`,
          url: track.url,
          title: track.title,
          artist: track.creator ?? "Unknown",
          duration: track.lengthSec,
        },
      ],
    );
  };

  const activeShowId = state.context?.showId ?? null;

  return (
    <section className="sp-view">
      <header className="sp-view__header">
        <h2 className="sp-view__title">Likes</h2>
        <div className="sp-view__subtitle">
          {likedShows.length.toLocaleString()} albums ·{" "}
          {likedTracks.length.toLocaleString()} songs
        </div>
        <div className="sp-likes__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "albums"}
            className="sp-chip"
            aria-pressed={mode === "albums"}
            onClick={() => setMode("albums")}
          >
            Albums
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "songs"}
            className="sp-chip"
            aria-pressed={mode === "songs"}
            onClick={() => setMode("songs")}
          >
            Songs
          </button>
        </div>
      </header>

      {mode === "albums" && (
        <ShowList
          shows={likedShows}
          onOpen={(s) => goToShow(s.id)}
          onPlay={onPlayShow}
          activeShowId={activeShowId}
          emptyLabel="No liked albums yet — tap the heart on any show."
        />
      )}

      {mode === "songs" && (
        <div className="sp-liked-songs">
          {likedTracks.length === 0 && (
            <div className="sp-empty">
              No liked songs yet — tap the heart next to a track.
            </div>
          )}
          {likedTracks.length > 0 && (
            <table className="sp-tracklist">
              <thead>
                <tr>
                  <th className="sp-tracklist__num">#</th>
                  <th>Title</th>
                  <th>Show</th>
                  <th className="sp-tracklist__duration">Duration</th>
                  <th className="sp-liked-songs__heart-col" aria-label="Liked" />
                </tr>
              </thead>
              <tbody>
                {likedTracks.map((t, i) => {
                  const active =
                    state.context?.showId === t.showId &&
                    state.queue[state.currentIndex]?.title === t.title;
                  return (
                    <tr
                      key={t.key}
                      className={`sp-tracklist__row ${active ? "sp-tracklist__row--active" : ""}`}
                      onDoubleClick={() => onPlayTrack(t.key)}
                    >
                      <td className="sp-tracklist__num">
                        <span className="sp-tracklist__num-label">
                          {active && state.isPlaying ? "▶" : i + 1}
                        </span>
                        <button
                          type="button"
                          className="sp-tracklist__play"
                          aria-label={`Play ${t.title}`}
                          onClick={() => onPlayTrack(t.key)}
                        >
                          <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden>
                            <path d="M7 4l13 8-13 8V4z" fill="currentColor" />
                          </svg>
                        </button>
                      </td>
                      <td>
                        <div className="sp-tracklist__title">{t.title}</div>
                        {t.creator && (
                          <div className="sp-liked-songs__creator">{t.creator}</div>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="sp-liked-songs__show"
                          onClick={() => goToShow(t.showId)}
                        >
                          <span>{t.showTitle}</span>
                          {t.date && (
                            <span className="sp-liked-songs__date">{t.date}</span>
                          )}
                        </button>
                      </td>
                      <td className="sp-tracklist__duration">
                        {formatDuration(t.lengthSec)}
                      </td>
                      <td className="sp-liked-songs__heart-col">
                        <HeartButton
                          liked
                          size="sm"
                          label={t.title}
                          onToggle={() =>
                            toggleTrack({
                              showId: t.showId,
                              showTitle: t.showTitle,
                              creator: t.creator,
                              date: t.date,
                              name: t.name,
                              title: t.title,
                              trackNumber: t.trackNumber,
                              format: t.format,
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
      )}
    </section>
  );
}
