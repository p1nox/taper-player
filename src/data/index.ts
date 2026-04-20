import MiniSearch from "minisearch";
import { iaSearch, normalizeSearchDoc } from "./ia";
import type { IndexMeta, Show } from "./types";

const INDEX_BASE =
  "https://raw.githubusercontent.com/mnemonica-ai/taper-player-data/main/data";
const LS_KEY = "taper-player:index:v1";

export interface LoadedIndex {
  shows: Show[];
  search: MiniSearch<Show>;
  meta: IndexMeta;
  source: "github" | "localStorage" | "ia";
}

const SEARCH_FIELDS = ["creator", "venue", "city", "title", "year"];
const STORE_FIELDS = [
  "id",
  "creator",
  "creatorNormalized",
  "date",
  "year",
  "venue",
  "city",
  "state",
  "title",
  "formats",
  "lengthSec",
];

function newMiniSearch(): MiniSearch<Show> {
  return new MiniSearch<Show>({
    fields: SEARCH_FIELDS,
    storeFields: STORE_FIELDS,
    searchOptions: {
      boost: { creator: 3, venue: 1.5, city: 1.2 },
      prefix: true,
      fuzzy: 0.2,
    },
    extractField: (doc, field) => {
      const v = (doc as unknown as Record<string, unknown>)[field];
      if (v == null) return "";
      return String(v);
    },
  });
}

function buildSearch(shows: Show[]): MiniSearch<Show> {
  const idx = newMiniSearch();
  idx.addAll(shows);
  return idx;
}

interface StoredCache {
  meta: IndexMeta;
  shows: Show[];
  savedAt: string;
}

function readCache(): StoredCache | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCache;
    if (!parsed.shows || !parsed.meta) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(cache: StoredCache): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(cache));
  } catch {
    // Quota exceeded or private mode — ignore, we'll refetch next launch.
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${url} — HTTP ${r.status}`);
  return (await r.json()) as T;
}

async function fetchFromGitHub(): Promise<{ shows: Show[]; meta: IndexMeta } | null> {
  try {
    const meta = await fetchJson<IndexMeta>(`${INDEX_BASE}/meta.json`);
    const shows = await fetchJson<Show[]>(`${INDEX_BASE}/shows.min.json`);
    return { shows, meta };
  } catch {
    return null;
  }
}

async function fetchFromIa(
  onProgress?: (count: number) => void,
): Promise<{ shows: Show[]; meta: IndexMeta }> {
  const all: Show[] = [];
  let page = 1;
  while (true) {
    const res = await iaSearch("collection:aadamjacobs", page);
    const docs = res.response?.docs ?? [];
    for (const d of docs) all.push(normalizeSearchDoc(d));
    onProgress?.(all.length);
    if (docs.length < 1000) break;
    page += 1;
    if (page > 50) break;
  }
  return {
    shows: all,
    meta: {
      generatedAt: new Date().toISOString(),
      count: all.length,
      schemaVersion: 1,
    },
  };
}

export interface LoadOptions {
  onProgress?: (stage: string, detail?: string) => void;
  forceRefresh?: boolean;
}

export async function loadIndex(opts: LoadOptions = {}): Promise<LoadedIndex> {
  const { onProgress, forceRefresh } = opts;

  if (!forceRefresh) {
    const cache = readCache();
    if (cache) {
      onProgress?.("cache", `${cache.shows.length} shows (cached)`);
      const search = buildSearch(cache.shows);
      void revalidate(cache.meta);
      return { shows: cache.shows, search, meta: cache.meta, source: "localStorage" };
    }
  }

  onProgress?.("github", "fetching index");
  const gh = await fetchFromGitHub();
  if (gh) {
    writeCache({ meta: gh.meta, shows: gh.shows, savedAt: new Date().toISOString() });
    onProgress?.("github", `${gh.shows.length} shows`);
    return { ...gh, search: buildSearch(gh.shows), source: "github" };
  }

  onProgress?.("ia", "loading live from Internet Archive…");
  const ia = await fetchFromIa((n) => onProgress?.("ia", `${n} shows…`));
  writeCache({ meta: ia.meta, shows: ia.shows, savedAt: new Date().toISOString() });
  return { ...ia, search: buildSearch(ia.shows), source: "ia" };
}

async function revalidate(current: IndexMeta): Promise<void> {
  try {
    const meta = await fetchJson<IndexMeta>(`${INDEX_BASE}/meta.json`);
    if (meta.generatedAt === current.generatedAt) return;
    const shows = await fetchJson<Show[]>(`${INDEX_BASE}/shows.min.json`);
    writeCache({ meta, shows, savedAt: new Date().toISOString() });
    window.dispatchEvent(
      new CustomEvent("taper-player:index-updated", {
        detail: { meta, shows },
      }),
    );
  } catch {
    // Silent fail — we already have a usable cached index.
  }
}
