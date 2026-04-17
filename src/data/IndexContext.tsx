import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { loadIndex, LoadedIndex } from "./index";

interface IndexState {
  index: LoadedIndex | null;
  status: string;
  detail: string | undefined;
  error: string | null;
}

const IndexCtx = createContext<IndexState | null>(null);

export function useIndex(): IndexState {
  const s = useContext(IndexCtx);
  if (!s) throw new Error("useIndex used outside IndexProvider");
  return s;
}

export function IndexProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<IndexState>({
    index: null,
    status: "Loading index…",
    detail: undefined,
    error: null,
  });

  useEffect(() => {
    loadIndex({
      onProgress: (stage, detail) => {
        const label =
          { cache: "Using cached index", github: "Fetching index", ia: "Loading from Internet Archive" }[stage] ??
          stage;
        setState((s) => ({ ...s, status: label, detail }));
      },
    })
      .then((index) => setState({ index, status: "Ready", detail: undefined, error: null }))
      .catch((e) => setState((s) => ({ ...s, error: String(e) })));
  }, []);

  return <IndexCtx.Provider value={state}>{children}</IndexCtx.Provider>;
}
