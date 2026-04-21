import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

export type TabKey = "search" | "likes" | "recent" | "artists" | "years" | "venues";

export type Route =
  | { kind: "tab"; tab: TabKey; query?: string }
  | { kind: "show"; showId: string };

interface Nav {
  current: Route;
  canBack: boolean;
  canForward: boolean;
  push: (route: Route) => void;
  replace: (route: Route) => void;
  back: () => void;
  forward: () => void;
  goToTab: (tab: TabKey) => void;
  goToShow: (showId: string) => void;
  setSearchQuery: (q: string) => void;
  searchQuery: string;
}

const NavCtx = createContext<Nav | null>(null);

export function useNav(): Nav {
  const n = useContext(NavCtx);
  if (!n) throw new Error("useNav used outside NavProvider");
  return n;
}

const INITIAL_ROUTE: Route = { kind: "tab", tab: "search" };

export function NavProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Route[]>([INITIAL_ROUTE]);
  const [cursor, setCursor] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");

  const push = useCallback((route: Route) => {
    setStack((prev) => {
      const trimmed = prev.slice(0, cursor + 1);
      return [...trimmed, route];
    });
    setCursor((c) => c + 1);
  }, [cursor]);

  const replace = useCallback((route: Route) => {
    setStack((prev) => {
      const copy = [...prev];
      copy[cursor] = route;
      return copy;
    });
  }, [cursor]);

  const back = useCallback(() => {
    setCursor((c) => Math.max(0, c - 1));
  }, []);

  const forward = useCallback(() => {
    setCursor((c) => Math.min(stack.length - 1, c + 1));
  }, [stack.length]);

  const goToTab = useCallback(
    (tab: TabKey) => {
      const top = stack[cursor];
      if (top.kind === "tab" && top.tab === tab) return;
      push({ kind: "tab", tab });
    },
    [push, stack, cursor],
  );

  const goToShow = useCallback(
    (showId: string) => {
      const top = stack[cursor];
      if (top.kind === "show" && top.showId === showId) return;
      push({ kind: "show", showId });
    },
    [push, stack, cursor],
  );

  const value = useMemo<Nav>(
    () => ({
      current: stack[cursor],
      canBack: cursor > 0,
      canForward: cursor < stack.length - 1,
      push,
      replace,
      back,
      forward,
      goToTab,
      goToShow,
      searchQuery,
      setSearchQuery,
    }),
    [stack, cursor, push, replace, back, forward, goToTab, goToShow, searchQuery],
  );

  return <NavCtx.Provider value={value}>{children}</NavCtx.Provider>;
}
