import type { Show } from "../data/types";

export function displayArtist(shows: Show[]): string {
  const freq = new Map<string, number>();
  for (const s of shows) {
    if (!s.creator) continue;
    freq.set(s.creator, (freq.get(s.creator) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [name, n] of freq) {
    if (n > bestCount) {
      bestCount = n;
      best = name;
    }
  }
  return best ?? shows[0]?.creator ?? "Unknown artist";
}

export function showRowLabel(s: Show): { primary: string; secondary: string } {
  const date = s.date ?? "—";
  const venue = s.venue ?? "";
  const city = s.city ?? "";
  const locBits = [venue, city].filter(Boolean).join(" · ");
  return {
    primary: s.creator ?? s.title ?? s.id,
    secondary: [date, locBits].filter(Boolean).join("  ·  "),
  };
}

export function formatDuration(sec: number | null | undefined): string {
  if (sec == null) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}
