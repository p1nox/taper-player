import { useMemo, useState } from "react";
import { useIndex } from "../data/IndexContext";
import { useNav } from "../nav";
import { usePlayer } from "../player/PlayerContext";
import { playShowFromIndex } from "../player/playShow";
import type { Show } from "../data/types";
import { displayArtist } from "./helpers";
import { ShowList } from "./ShowList";

interface Artist {
  key: string;
  name: string;
  count: number;
}

export function ArtistsView() {
  const { index } = useIndex();
  const { goToShow } = useNav();
  const { engine, state } = usePlayer();

  const artists = useMemo<Artist[]>(() => {
    if (!index) return [];
    const groups = new Map<string, Show[]>();
    for (const s of index.shows) {
      const arr = groups.get(s.creatorNormalized) ?? [];
      arr.push(s);
      groups.set(s.creatorNormalized, arr);
    }
    const out: Artist[] = [];
    for (const [key, group] of groups) {
      out.push({ key, name: displayArtist(group), count: group.length });
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [index]);

  const [selectedKey, setSelectedKey] = useState<string | null>(
    artists[0]?.key ?? null,
  );

  const current = useMemo<Show[]>(() => {
    if (!index || !selectedKey) return [];
    return index.shows
      .filter((s) => s.creatorNormalized === selectedKey)
      .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  }, [index, selectedKey]);

  if (!index) return null;

  const activeKey = selectedKey ?? artists[0]?.key ?? null;

  return (
    <section className="sp-view sp-view--split">
      <aside className="sp-split__left">
        <header className="sp-split__header">Artists ({artists.length})</header>
        <div className="sp-group-list">
          {artists.map((a) => (
            <button
              key={a.key}
              type="button"
              className={`sp-group-row ${activeKey === a.key ? "sp-group-row--active" : ""}`}
              onClick={() => setSelectedKey(a.key)}
            >
              <span className="sp-group-row__name">{a.name}</span>
              <span className="sp-group-row__count">{a.count}</span>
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
          emptyLabel="Pick an artist"
        />
      </div>
    </section>
  );
}
