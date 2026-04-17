import { useMemo, useState } from "react";
import { useIndex } from "../data/IndexContext";
import { useNav } from "../nav";
import { usePlayer } from "../player/PlayerContext";
import { playShowFromIndex } from "../player/playShow";
import { ShowList } from "./ShowList";

type SortMode = "count" | "name";

interface VenueRow {
  key: string;
  name: string;
  count: number;
}

export function VenuesView() {
  const { index } = useIndex();
  const { goToShow } = useNav();
  const { engine, state } = usePlayer();
  const [sort, setSort] = useState<SortMode>("count");

  const venues = useMemo<VenueRow[]>(() => {
    if (!index) return [];
    const groups = new Map<string, { name: string; count: number }>();
    for (const s of index.shows) {
      const name = s.venue?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const existing = groups.get(key);
      if (existing) existing.count += 1;
      else groups.set(key, { name, count: 1 });
    }
    const arr: VenueRow[] = [...groups.entries()].map(([key, v]) => ({ key, ...v }));
    if (sort === "count")
      arr.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    else arr.sort((a, b) => a.name.localeCompare(b.name));
    return arr;
  }, [index, sort]);

  const [selected, setSelected] = useState<string | null>(null);
  const activeKey = selected ?? venues[0]?.key ?? null;

  const current = useMemo(() => {
    if (!index || !activeKey) return [];
    return index.shows
      .filter((s) => s.venue?.toLowerCase() === activeKey)
      .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  }, [index, activeKey]);

  if (!index) return null;

  return (
    <section className="sp-view sp-view--split">
      <aside className="sp-split__left">
        <header className="sp-split__header">
          <span>Venues ({venues.length})</span>
          <div className="sp-split__header-actions">
            <button
              type="button"
              className="sp-chip sp-chip--sm"
              aria-pressed={sort === "count"}
              onClick={() => setSort("count")}
            >
              Count
            </button>
            <button
              type="button"
              className="sp-chip sp-chip--sm"
              aria-pressed={sort === "name"}
              onClick={() => setSort("name")}
            >
              Name
            </button>
          </div>
        </header>
        <div className="sp-group-list">
          {venues.map((v) => (
            <button
              key={v.key}
              type="button"
              className={`sp-group-row ${activeKey === v.key ? "sp-group-row--active" : ""}`}
              onClick={() => setSelected(v.key)}
            >
              <span className="sp-group-row__name">{v.name}</span>
              <span className="sp-group-row__count">{v.count}</span>
            </button>
          ))}
        </div>
      </aside>
      <div className="sp-split__right">
        <ShowList
          shows={current}
          onOpen={(s) => goToShow(s.id)}
          onPlay={(s) => {
            goToShow(s.id);
            void playShowFromIndex(engine, s);
          }}
          activeShowId={state.context?.showId ?? null}
          emptyLabel="Pick a venue"
        />
      </div>
    </section>
  );
}
