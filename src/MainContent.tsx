import { ArtistsView } from "./browse/ArtistsView";
import { HistoryView } from "./browse/HistoryView";
import { LikesView } from "./browse/LikesView";
import { SearchView } from "./browse/SearchView";
import { VenuesView } from "./browse/VenuesView";
import { YearsView } from "./browse/YearsView";
import { useIndex } from "./data/IndexContext";
import { useNav } from "./nav";
import { ShowView } from "./views/ShowView";

export function MainContent() {
  const { current, back } = useNav();
  const { index, status, detail, error } = useIndex();

  if (error) {
    return (
      <div className="sp-view sp-view--centered">
        <div className="sp-empty">
          <div>Failed to load index</div>
          <div className="sp-empty__detail">{error}</div>
          <button
            type="button"
            className="sp-btn"
            onClick={() => location.reload()}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!index) {
    return (
      <div className="sp-view sp-view--centered">
        <div className="sp-splash">
          <div className="sp-splash__brand">Taper Player</div>
          <div className="sp-splash__status">{status}</div>
          {detail && <div className="sp-splash__detail">{detail}</div>}
        </div>
      </div>
    );
  }

  if (current.kind === "show") {
    return <ShowView showId={current.showId} onBack={back} />;
  }

  switch (current.tab) {
    case "search":
      return <SearchView />;
    case "likes":
      return <LikesView />;
    case "recent":
      return <HistoryView />;
    case "artists":
      return <ArtistsView />;
    case "years":
      return <YearsView />;
    case "venues":
      return <VenuesView />;
  }
}
