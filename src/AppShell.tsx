import { useEffect, useRef, useState, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import "./ui/app.css";
import { AboutDialog } from "./AboutDialog";
import { IndexProvider, useIndex } from "./data/IndexContext";
import { HistoryProvider } from "./history/HistoryContext";
import { LikesProvider } from "./likes/LikesContext";
import { MainContent } from "./MainContent";
import { NavProvider, TabKey, useNav } from "./nav";
import { PlayerBar } from "./player/PlayerBar";
import { PlayerProvider } from "./player/PlayerContext";
import { RefreshDialog } from "./RefreshDialog";
import { ThemeProvider, THEMES, useTheme, type ThemeKey } from "./theme/ThemeContext";

const AJC_URL = "https://archive.org/details/aadamjacobs";
const IA_DONATE_URL = "https://archive.org/donate";

export function AppShell() {
  return (
    <ThemeProvider>
      <LikesProvider>
        <PlayerProvider>
          <HistoryProvider>
            <NavProvider>
              <IndexProvider>
                <Shell />
              </IndexProvider>
            </NavProvider>
          </HistoryProvider>
        </PlayerProvider>
      </LikesProvider>
    </ThemeProvider>
  );
}

function Shell() {
  const { goToShow } = useNav();
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  return (
    <div className="sp-app">
      <TopBar onOpenAbout={() => setIsAboutOpen(true)} />
      <div className="sp-app__body">
        <Sidebar />
        <main className="sp-app__content">
          <MainContent />
        </main>
      </div>
      <PlayerBar onOpenContext={goToShow} />
      {isAboutOpen && <AboutDialog onClose={() => setIsAboutOpen(false)} />}
      <RefreshDialog />
    </div>
  );
}

function TopBar({ onOpenAbout }: { onOpenAbout: () => void }) {
  const { canBack, canForward, back, forward, current, goToTab, searchQuery, setSearchQuery } =
    useNav();
  const { refresh, refreshing } = useIndex();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Focus the search box when the app loads.
    inputRef.current?.focus();
  }, []);

  const onChange = (value: string) => {
    setSearchQuery(value);
    if (current.kind !== "tab" || current.tab !== "search") {
      goToTab("search");
    }
  };

  const clear = () => {
    setSearchQuery("");
    inputRef.current?.focus();
  };

  return (
    <header className="sp-topbar">
      <div className="sp-topbar__brand">
        <button
          type="button"
          className="sp-topbar__brand-btn"
          aria-label="About Taper Player"
          onClick={onOpenAbout}
        >
          <img src="/logo.png" alt="Taper Player" className="sp-topbar__logo" />
        </button>
      </div>
      <div className="sp-topbar__nav">
        <button
          type="button"
          className="sp-topbar__nav-btn"
          aria-label="Back"
          disabled={!canBack}
          onClick={back}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <button
          type="button"
          className="sp-topbar__nav-btn"
          aria-label="Forward"
          disabled={!canForward}
          onClick={forward}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      <div className="sp-topbar__center">
        <button
          type="button"
          className="sp-topbar__home"
          aria-label="Home"
          onClick={() => goToTab("search")}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 10l9-7 9 7v11a2 2 0 01-2 2h-4v-6H10v6H6a2 2 0 01-2-2V10z" />
          </svg>
        </button>
        <div className="sp-topbar__search">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onChange(e.currentTarget.value)}
            placeholder="What do you want to play?"
            spellCheck={false}
          />
          {searchQuery && (
            <button
              type="button"
              className="sp-topbar__clear"
              aria-label="Clear"
              onClick={clear}
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className="sp-topbar__right">
        <a
          href={AJC_URL}
          className="sp-topbar__source"
          onClick={(e) => {
            e.preventDefault();
            void openUrl(AJC_URL);
          }}
        >
          <span>Aadam Jacobs Collection</span>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
        </a>
        <a
          href={IA_DONATE_URL}
          className="sp-topbar__ia"
          aria-label="Donate to the Internet Archive"
          title="Donate to the Internet Archive"
          onClick={(e) => {
            e.preventDefault();
            void openUrl(IA_DONATE_URL);
          }}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polygon points="12 2 22 7 2 7" fill="currentColor" stroke="none" />
            <line x1="3" y1="9" x2="21" y2="9" />
            <line x1="5" y1="9" x2="5" y2="18" />
            <line x1="9.5" y1="9" x2="9.5" y2="18" />
            <line x1="14.5" y1="9" x2="14.5" y2="18" />
            <line x1="19" y1="9" x2="19" y2="18" />
            <line x1="2" y1="20" x2="22" y2="20" fill="currentColor" stroke="currentColor" strokeWidth="2" />
          </svg>
        </a>
        <ThemeSwitcher />
        <TopBarMenu
          onOpenAbout={onOpenAbout}
          onRefresh={refresh}
          refreshing={refreshing}
        />
      </div>
    </header>
  );
}

function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (next: ThemeKey) => {
    setTheme(next);
    setOpen(false);
  };

  return (
    <div className="sp-topbar__menu" ref={wrapRef}>
      <button
        type="button"
        className="sp-topbar__menu-btn"
        aria-label="Switch theme"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <circle cx="7.5" cy="10.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="12" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="16.5" cy="10.5" r="1.2" fill="currentColor" stroke="none" />
          <path d="M12 21a2.5 2.5 0 002.5-2.5c0-1.2-1-1.8-1-2.8 0-.8.7-1.2 1.5-1.2H16a3 3 0 003-3" />
        </svg>
      </button>
      {open && (
        <div className="sp-topbar__menu-pop" role="menu">
          {THEMES.map((opt) => (
            <button
              key={opt.key}
              type="button"
              role="menuitemradio"
              aria-checked={theme === opt.key}
              className={`sp-topbar__menu-item ${theme === opt.key ? "sp-topbar__menu-item--active" : ""}`}
              onClick={() => pick(opt.key)}
            >
              <span className={`sp-theme-swatch sp-theme-swatch--${opt.key}`} aria-hidden />
              <span className="sp-topbar__menu-label">
                <span>{opt.label}</span>
                <span className="sp-topbar__menu-hint">{opt.hint}</span>
              </span>
              {theme === opt.key && (
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function TopBarMenu({
  onOpenAbout,
  onRefresh,
  refreshing,
}: {
  onOpenAbout: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div className="sp-topbar__menu" ref={wrapRef}>
      <button
        type="button"
        className="sp-topbar__menu-btn"
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden>
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      {open && (
        <div className="sp-topbar__menu-pop" role="menu">
          <button
            type="button"
            role="menuitem"
            className="sp-topbar__menu-item"
            disabled={refreshing}
            onClick={() => choose(onRefresh)}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            <span>{refreshing ? "Refreshing collection…" : "Refresh collection"}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="sp-topbar__menu-item"
            onClick={() => choose(onOpenAbout)}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span>About</span>
          </button>
        </div>
      )}
    </div>
  );
}

function Sidebar() {
  const { current, goToTab } = useNav();
  const { index } = useIndex();
  const activeTab: TabKey | null =
    current.kind === "tab" ? current.tab : null;

  const items: { key: TabKey; label: string; hint: string; icon: ReactNode }[] = [
    {
      key: "search",
      label: "Search",
      hint: "All shows",
      icon: (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      ),
    },
    {
      key: "likes",
      label: "Likes",
      hint: "Favorites",
      icon: (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21s-7.5-4.5-9.5-9.5C1 7.5 4 4 7.5 4c1.9 0 3.5 1.1 4.5 2.6C13 5.1 14.6 4 16.5 4 20 4 23 7.5 21.5 11.5 19.5 16.5 12 21 12 21z" />
        </svg>
      ),
    },
    {
      key: "recent",
      label: "Recent",
      hint: "Last 100 songs",
      icon: (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15 14" />
        </svg>
      ),
    },
    {
      key: "artists",
      label: "Artists",
      hint: "By performer",
      icon: (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="7" r="4" />
          <path d="M4 21v-2a4 4 0 014-4h8a4 4 0 014 4v2" />
        </svg>
      ),
    },
    {
      key: "years",
      label: "Years",
      hint: "By recording year",
      icon: (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      ),
    },
    {
      key: "venues",
      label: "Venues",
      hint: "By place",
      icon: (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 1118 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      ),
    },
  ];

  return (
    <nav className="sp-sidebar">
      <div className="sp-sidebar__brand">Your Library</div>
      <div className="sp-sidebar__nav">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`sp-sidebar__item ${activeTab === item.key ? "sp-sidebar__item--active" : ""}`}
            onClick={() => goToTab(item.key)}
          >
            <span className="sp-sidebar__icon">{item.icon}</span>
            <span className="sp-sidebar__label">
              <span>{item.label}</span>
              <span className="sp-sidebar__hint">{item.hint}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="sp-sidebar__spacer" />
      {index && (
        <div className="sp-sidebar__meta">
          <div>
            <strong>{index.shows.length.toLocaleString()}</strong> shows
          </div>
          <div>Source: {index.source}</div>
          <div>Index: {index.meta.generatedAt.slice(0, 10)}</div>
        </div>
      )}
    </nav>
  );
}
