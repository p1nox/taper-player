import type { MouseEvent } from "react";

interface Props {
  liked: boolean;
  onToggle: () => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}

export function HeartButton({ liked, onToggle, label, size = "md", className }: Props) {
  const dim = size === "sm" ? 14 : 18;
  const handle = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onToggle();
  };
  return (
    <button
      type="button"
      className={`sp-heart ${liked ? "sp-heart--on" : ""} sp-heart--${size} ${className ?? ""}`}
      aria-pressed={liked}
      aria-label={liked ? `Unlike ${label}` : `Like ${label}`}
      title={liked ? "Unlike" : "Like"}
      onClick={handle}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <svg viewBox="0 0 24 24" width={dim} height={dim} aria-hidden>
        <path
          d="M12 21s-7.5-4.5-9.5-9.5C1 7.5 4 4 7.5 4c1.9 0 3.5 1.1 4.5 2.6C13 5.1 14.6 4 16.5 4 20 4 23 7.5 21.5 11.5 19.5 16.5 12 21 12 21z"
          fill={liked ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
