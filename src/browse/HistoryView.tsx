import { useMemo } from "react";
import { useIndex } from "../data/IndexContext";
import { useHistory, type HistoryEntry } from "../history/HistoryContext";
import { useNav } from "../nav";
import { usePlayer } from "../player/PlayerContext";
import { formatDuration } from "./helpers";

export function HistoryView() {
  const { index } = useIndex();
  const { goToShow } = useNav();
  const { engine, state } = usePlayer();
  const { entries, clear } = useHistory();

  const showById = useMemo(() => {
    if (!index) return new Map();
    return new Map(index.shows.map((s) => [s.id, s]));
  }, [index]);

  if (!index) return null;

  const onPlay = (entry: HistoryEntry) => {
    engine.playShow(
      { showId: entry.showId, showTitle: entry.showTitle },
      [
        {
          id: `${entry.showId}::history::${entry.title}`,
          url: entry.url,
          title: entry.title,
          artist: entry.artist,
          duration: entry.lengthSec,
        },
      ],
    );
  };

  return (
    <section className="sp-view">
      <header className="sp-view__header">
        <h2 className="sp-view__title">Recently played</h2>
        <div className="sp-view__subtitle">
          {entries.length.toLocaleString()} of 100 most recent songs
        </div>
        {entries.length > 0 && (
          <div className="sp-likes__tabs">
            <button
              type="button"
              className="sp-chip"
              onClick={clear}
              title="Clear listening history"
            >
              Clear history
            </button>
          </div>
        )}
      </header>

      <div className="sp-liked-songs">
        {entries.length === 0 && (
          <div className="sp-empty">
            No songs yet — play something and it'll show up here.
          </div>
        )}
        {entries.length > 0 && (
          <table className="sp-tracklist">
            <thead>
              <tr>
                <th className="sp-tracklist__num">#</th>
                <th>Title</th>
                <th>Show</th>
                <th className="sp-tracklist__duration">Duration</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((t, i) => {
                const active =
                  state.context?.showId === t.showId &&
                  state.queue[state.currentIndex]?.title === t.title;
                const show = showById.get(t.showId);
                const date = show?.date ?? null;
                return (
                  <tr
                    key={`${t.key}::${t.playedAt}`}
                    className={`sp-tracklist__row ${active ? "sp-tracklist__row--active" : ""}`}
                    onDoubleClick={() => onPlay(t)}
                  >
                    <td className="sp-tracklist__num">
                      <span className="sp-tracklist__num-label">
                        {active && state.isPlaying ? "▶" : i + 1}
                      </span>
                      <button
                        type="button"
                        className="sp-tracklist__play"
                        aria-label={`Play ${t.title}`}
                        onClick={() => onPlay(t)}
                      >
                        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden>
                          <path d="M7 4l13 8-13 8V4z" fill="currentColor" />
                        </svg>
                      </button>
                    </td>
                    <td>
                      <div className="sp-tracklist__title">{t.title}</div>
                      {t.artist && (
                        <div className="sp-liked-songs__creator">{t.artist}</div>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="sp-liked-songs__show"
                        onClick={() => goToShow(t.showId)}
                      >
                        <span>{t.showTitle}</span>
                        {date && (
                          <span className="sp-liked-songs__date">{date}</span>
                        )}
                      </button>
                    </td>
                    <td className="sp-tracklist__duration">
                      {formatDuration(t.lengthSec)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
