import type { Show } from "../data/types";
import { HeartButton } from "../likes/HeartButton";
import { useLikes } from "../likes/LikesContext";
import { showRowLabel } from "./helpers";

interface Props {
  shows: Show[];
  onOpen: (show: Show) => void;
  onPlay: (show: Show) => void;
  activeShowId?: string | null;
  emptyLabel?: string;
}

export function ShowList({ shows, onOpen, onPlay, activeShowId, emptyLabel }: Props) {
  const { isShowLiked, toggleShow } = useLikes();

  if (shows.length === 0) {
    return <div className="sp-empty">{emptyLabel ?? "No shows"}</div>;
  }
  return (
    <div className="sp-show-list">
      {shows.map((s) => {
        const { primary, secondary } = showRowLabel(s);
        const active = s.id === activeShowId;
        const liked = isShowLiked(s.id);
        return (
          <button
            key={s.id}
            type="button"
            className={`sp-show-row ${active ? "sp-show-row--active" : ""}`}
            onClick={() => onOpen(s)}
            onDoubleClick={() => onPlay(s)}
          >
            <div
              className="sp-show-row__play"
              role="button"
              aria-label="Play"
              onClick={(e) => {
                e.stopPropagation();
                onPlay(s);
              }}
            >
              <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden>
                <path d="M7 4l13 8-13 8V4z" fill="currentColor" />
              </svg>
            </div>
            <div className="sp-show-row__text">
              <div className="sp-show-row__primary">{primary}</div>
              <div className="sp-show-row__secondary">{secondary}</div>
            </div>
            <HeartButton
              liked={liked}
              size="sm"
              label={primary}
              className="sp-show-row__heart"
              onToggle={() => toggleShow(s.id)}
            />
          </button>
        );
      })}
    </div>
  );
}
