export interface Show {
  id: string;
  creator: string | null;
  creatorNormalized: string;
  date: string | null;
  year: number | null;
  venue: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  title: string | null;
  formats: string[];
  lengthSec: number | null;
  taper: string | null;
  source: string | null;
  addedAt: string | null;
}

export interface IndexMeta {
  generatedAt: string;
  count: number;
  schemaVersion: number;
}

export interface TrackFile {
  name: string;
  title: string;
  trackNumber: number | null;
  format: string;
  lengthSec: number | null;
  url: string;
}

export interface ShowDetail {
  id: string;
  title: string;
  creator: string | null;
  date: string | null;
  venue: string | null;
  notes: string | null;
  source: string | null;
  taper: string | null;
  lineage: string | null;
  description: string | null;
  topics: string[];
  itemSizeBytes: number | null;
  mp3: TrackFile[];
  flac: TrackFile[];
  hasFlac: boolean;
}

export type PreferredFormat = "mp3" | "flac";
