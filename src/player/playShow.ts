import { iaMetadata, normalizeMetadata } from "../data/ia";
import type { Show } from "../data/types";
import { AudioEngine, EngineTrack } from "./engine";

export async function playShowFromIndex(
  engine: AudioEngine,
  show: Show,
): Promise<{ played: boolean; trackCount: number }> {
  const res = await iaMetadata(show.id);
  const detail = normalizeMetadata(show.id, res);
  const source = detail.mp3.length ? detail.mp3 : detail.flac;
  if (source.length === 0) return { played: false, trackCount: 0 };
  const tracks: EngineTrack[] = source.map((t, i) => ({
    id: `${detail.id}::${i}`,
    url: t.url,
    title: t.title,
    artist: detail.creator ?? show.creator ?? "Unknown",
    duration: t.lengthSec,
  }));
  engine.playShow({ showId: detail.id, showTitle: detail.title }, tracks);
  return { played: true, trackCount: tracks.length };
}
