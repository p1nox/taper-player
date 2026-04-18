import { invoke } from "@tauri-apps/api/core";
import type { Show, ShowDetail, TrackFile } from "./types";

interface IaSearchResponse {
  response?: {
    numFound?: number;
    start?: number;
    docs?: IaSearchDoc[];
  };
}

interface IaSearchDoc {
  identifier: string;
  creator?: string | string[];
  date?: string;
  venue?: string | string[];
  coverage?: string | string[];
  title?: string;
  format?: string | string[];
  runtime?: string;
}

interface IaMetadataFile {
  name: string;
  format?: string;
  title?: string;
  track?: string | number;
  length?: string | number;
}

interface IaMetadataResponse {
  metadata?: {
    identifier?: string;
    title?: string | string[];
    creator?: string | string[];
    date?: string;
    venue?: string | string[];
    coverage?: string | string[];
    notes?: string | string[];
    source?: string | string[];
    taper?: string | string[];
    lineage?: string | string[];
    description?: string | string[];
    subject?: string | string[];
  };
  files?: IaMetadataFile[];
  item_size?: number;
}

export async function iaSearch(query: string, page: number): Promise<IaSearchResponse> {
  return invoke<IaSearchResponse>("ia_search", { query, page });
}

export async function iaMetadata(identifier: string): Promise<IaMetadataResponse> {
  return invoke<IaMetadataResponse>("ia_metadata", { identifier });
}

function asString(v: unknown): string | null {
  if (Array.isArray(v)) return v.length ? String(v[0]) : null;
  if (typeof v === "string") return v.trim() || null;
  if (v == null) return null;
  return String(v);
}

function asStringList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string") return [v];
  return [];
}

export function normalizeCreator(raw: string | null): string {
  if (!raw) return "unknown";
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .slice(0, 64) || "unknown";
}

function parseRuntime(runtime: string | undefined): number | null {
  if (!runtime) return null;
  const s = runtime.trim();
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const m = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (!m) return null;
  if (m[3]) {
    return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10);
  }
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function parseYear(date: string | null): number | null {
  if (!date) return null;
  const m = date.match(/^(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

function splitCoverage(cov: string | null): { city: string | null; state: string | null; country: string | null } {
  if (!cov) return { city: null, state: null, country: null };
  const parts = cov.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
  return {
    city: parts[0] ?? null,
    state: parts[1] ?? null,
    country: parts[2] ?? null,
  };
}

export function normalizeSearchDoc(doc: IaSearchDoc): Show {
  const creator = asString(doc.creator);
  const date = asString(doc.date);
  const venueRaw = asString(doc.venue) ?? asString(doc.coverage);
  const coverage = asString(doc.coverage);
  const { city, state, country } = splitCoverage(coverage);
  const formats = asStringList(doc.format);
  return {
    id: doc.identifier,
    creator,
    creatorNormalized: normalizeCreator(creator),
    date,
    year: parseYear(date),
    venue: venueRaw,
    city,
    state,
    country,
    title: asString(doc.title),
    formats,
    lengthSec: parseRuntime(doc.runtime),
    taper: "Aadam Jacobs",
    source: null,
    addedAt: null,
  };
}

function fileLengthSec(len: string | number | undefined): number | null {
  if (len == null) return null;
  if (typeof len === "number") return Math.round(len);
  return parseRuntime(len);
}

function fileIsMp3(f: IaMetadataFile): boolean {
  const fmt = (f.format ?? "").toLowerCase();
  return fmt.includes("mp3");
}

function fileIsFlac(f: IaMetadataFile): boolean {
  const fmt = (f.format ?? "").toLowerCase();
  return fmt === "flac";
}

function preferVbr(a: IaMetadataFile, b: IaMetadataFile): IaMetadataFile {
  const aVbr = (a.format ?? "").toLowerCase().includes("vbr");
  const bVbr = (b.format ?? "").toLowerCase().includes("vbr");
  if (aVbr && !bVbr) return a;
  if (!aVbr && bVbr) return b;
  return a;
}

export function normalizeMetadata(
  identifier: string,
  res: IaMetadataResponse,
): ShowDetail {
  const m = res.metadata ?? {};
  const files = res.files ?? [];

  const mp3Files = files.filter(fileIsMp3);
  const flacFiles = files.filter(fileIsFlac);

  const byBase = new Map<string, IaMetadataFile>();
  for (const f of mp3Files) {
    const base = f.name.replace(/\.[^.]+$/, "");
    const existing = byBase.get(base);
    byBase.set(base, existing ? preferVbr(existing, f) : f);
  }
  const mp3 = Array.from(byBase.values()).map((f) => toTrack(identifier, f));
  const flac = flacFiles.map((f) => toTrack(identifier, f));

  mp3.sort(byTrack);
  flac.sort(byTrack);

  return {
    id: identifier,
    title: asString(m.title) ?? identifier,
    creator: asString(m.creator),
    date: asString(m.date),
    venue: asString(m.venue) ?? asString(m.coverage),
    notes: asString(m.notes),
    source: asString(m.source),
    taper: asString(m.taper),
    lineage: asString(m.lineage),
    description: htmlToPlainText(asString(m.description)),
    topics: parseTopics(m.subject),
    itemSizeBytes:
      typeof res.item_size === "number" && Number.isFinite(res.item_size)
        ? res.item_size
        : null,
    mp3,
    flac,
    hasFlac: flac.length > 0,
  };
}

function htmlToPlainText(html: string | null): string | null {
  if (!html) return null;
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(div|p|li|h[1-6])>/gi, "\n");
  let text: string;
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(withBreaks, "text/html");
    text = doc.body.textContent ?? "";
  } else {
    text = withBreaks.replace(/<[^>]+>/g, "");
  }
  return text.replace(/\n{3,}/g, "\n\n").trim() || null;
}

function parseTopics(v: unknown): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: string) => {
    for (const part of raw.split(/[;,]/)) {
      const t = part.trim();
      if (!t) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(t);
    }
  };
  if (Array.isArray(v)) for (const s of v) push(String(s));
  else if (typeof v === "string") push(v);
  return out;
}

function toTrack(identifier: string, f: IaMetadataFile): TrackFile {
  const rawName = f.name.startsWith("/") ? f.name.slice(1) : f.name;
  const trackNumber = (() => {
    if (typeof f.track === "number") return f.track;
    if (typeof f.track === "string") {
      const m = f.track.match(/\d+/);
      return m ? parseInt(m[0], 10) : null;
    }
    return null;
  })();
  const title = (asString(f.title) ?? rawName.replace(/\.[^.]+$/, "")).trim();
  return {
    name: rawName,
    title,
    trackNumber,
    format: f.format ?? "",
    lengthSec: fileLengthSec(f.length),
    url: `https://archive.org/download/${encodeURIComponent(identifier)}/${rawName
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`,
  };
}

function byTrack(a: TrackFile, b: TrackFile): number {
  if (a.trackNumber != null && b.trackNumber != null) {
    return a.trackNumber - b.trackNumber;
  }
  if (a.trackNumber != null) return -1;
  if (b.trackNumber != null) return 1;
  return a.name.localeCompare(b.name);
}
