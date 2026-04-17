import { useMemo } from "react";
import { useIndex } from "../data/IndexContext";
import { useNav } from "../nav";
import { usePlayer } from "../player/PlayerContext";
import { playShowFromIndex } from "../player/playShow";
import type { Show } from "../data/types";
import { ShowList } from "./ShowList";

export function SearchView() {
  const { index } = useIndex();
  const { searchQuery, goToShow } = useNav();
  const { engine, state } = usePlayer();

  const results = useMemo<Show[]>(() => {
    if (!index) return [];
    const q = searchQuery.trim();
    if (!q) return index.shows.slice(0, 300);
    const byId = new Map(index.shows.map((s) => [s.id, s]));
    const hits = index.search.search(q, { prefix: true, fuzzy: 0.2 });
    return hits
      .map((h) => byId.get(String(h.id)))
      .filter((s): s is Show => !!s)
      .slice(0, 500);
  }, [index, searchQuery]);

  if (!index) return null;

  const onPlay = (show: Show) => {
    goToShow(show.id);
    void playShowFromIndex(engine, show);
  };
  const onOpen = (show: Show) => goToShow(show.id);

  return (
    <section className="sp-view">
      <header className="sp-view__header">
        <h2 className="sp-view__title">
          {searchQuery.trim() ? `Results for “${searchQuery}”` : "Browse shows"}
        </h2>
        <div className="sp-view__subtitle">
          {results.length.toLocaleString()} of {index.shows.length.toLocaleString()}{" "}
          shows
          {!searchQuery.trim() && " · showing first 300"}
        </div>
      </header>
      <ShowList
        shows={results}
        onOpen={onOpen}
        onPlay={onPlay}
        activeShowId={state.context?.showId ?? null}
        emptyLabel={searchQuery ? "No matches" : "Start typing to search"}
      />
    </section>
  );
}
