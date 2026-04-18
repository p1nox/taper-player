import { useMemo, useState } from "react";
import { useIndex } from "../data/IndexContext";
import { useNav } from "../nav";
import { usePlayer } from "../player/PlayerContext";
import { playShowFromIndex } from "../player/playShow";
import { ShowList } from "./ShowList";

export function YearsView() {
  const { index } = useIndex();
  const { goToShow } = useNav();
  const { engine, state } = usePlayer();

  const years = useMemo(() => {
    if (!index) return [];
    const counts = new Map<number, number>();
    for (const s of index.shows) {
      if (s.year == null) continue;
      counts.set(s.year, (counts.get(s.year) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0] - b[0]);
  }, [index]);

  const decades = useMemo(() => {
    const groups = new Map<number, [number, number][]>();
    for (const entry of years) {
      const decade = Math.floor(entry[0] / 10) * 10;
      const list = groups.get(decade);
      if (list) list.push(entry);
      else groups.set(decade, [entry]);
    }
    return [...groups.entries()].sort((a, b) => a[0] - b[0]);
  }, [years]);

  const [selected, setSelected] = useState<number | null>(
    years[0]?.[0] ?? null,
  );

  const current = useMemo(() => {
    if (!index || selected == null) return [];
    return index.shows
      .filter((s) => s.year === selected)
      .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  }, [index, selected]);

  if (!index) return null;

  return (
    <section className="sp-view">
      <header className="sp-view__header">
        <h2 className="sp-view__title">Years</h2>
        <div className="sp-view__subtitle">
          Shows by recording year — {years.length} years in the collection
        </div>
      </header>
      {decades.map(([decade, entries]) => (
        <div key={decade} className="sp-decade-group">
          <header className="sp-decade-group__header">{decade}s</header>
          <div className="sp-year-grid">
            {entries.map(([year, n]) => (
              <button
                key={year}
                type="button"
                className={`sp-year-card ${year === selected ? "sp-year-card--active" : ""}`}
                onClick={() => setSelected(year)}
              >
                <div className="sp-year-card__label">{year}</div>
                <div className="sp-year-card__count">{n} shows</div>
              </button>
            ))}
          </div>
        </div>
      ))}
      {selected != null && (
        <>
          <header className="sp-view__subheader">{selected}</header>
          <ShowList
            shows={current}
            onOpen={(s) => goToShow(s.id)}
            onPlay={(s) => {
              goToShow(s.id);
              void playShowFromIndex(engine, s);
            }}
            activeShowId={state.context?.showId ?? null}
            emptyLabel="No shows"
          />
        </>
      )}
    </section>
  );
}
