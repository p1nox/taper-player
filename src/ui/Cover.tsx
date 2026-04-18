import { useEffect, useState } from "react";

export function coverUrl(showId: string | null | undefined): string | null {
  if (!showId) return null;
  return `https://archive.org/services/img/${encodeURIComponent(showId)}`;
}

interface Props {
  showId: string | null | undefined;
  className?: string;
  placeholderSize?: number;
}

export function Cover({ showId, className, placeholderSize = 32 }: Props) {
  const [errored, setErrored] = useState(false);
  useEffect(() => setErrored(false), [showId]);
  const url = coverUrl(showId);
  return (
    <div className={className} aria-hidden>
      {url && !errored ? (
        <img
          className="sp-cover__img"
          src={url}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setErrored(true)}
        />
      ) : (
        <CoverPlaceholder size={placeholderSize} />
      )}
    </div>
  );
}

function CoverPlaceholder({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.5" />
      <circle
        cx="12"
        cy="12"
        r="6"
        strokeDasharray="2 3"
        opacity="0.4"
      />
    </svg>
  );
}
