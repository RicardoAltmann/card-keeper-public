import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

interface AppState {
  selectedCollectionId: string | null;
  setSelectedCollectionId: (id: string | null) => void;
  selectedCardId: string | null;
  setSelectedCardId: (id: string | null) => void;
  globalSearch: string;
  setGlobalSearch: (s: string) => void;
  dayFilter: string | null; // YYYY-MM-DD
  setDayFilter: (d: string | null) => void;
}

const Ctx = createContext<AppState | null>(null);

const COLLECTION_KEY = "spellbook:selected-collection-id";

function loadInitialCollectionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(COLLECTION_KEY);
  } catch {
    return null;
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [selectedCollectionId, setSelectedCollectionIdState] = useState<string | null>(
    loadInitialCollectionId,
  );
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState("");
  const [dayFilter, setDayFilter] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (selectedCollectionId) window.localStorage.setItem(COLLECTION_KEY, selectedCollectionId);
      else window.localStorage.removeItem(COLLECTION_KEY);
    } catch {
      /* noop */
    }
  }, [selectedCollectionId]);

  return (
    <Ctx.Provider
      value={{
        selectedCollectionId,
        setSelectedCollectionId: (id) => {
          setSelectedCollectionIdState(id);
          setSelectedCardId(null);
        },
        selectedCardId,
        setSelectedCardId,
        globalSearch,
        setGlobalSearch,
        dayFilter,
        setDayFilter,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useAppState = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("AppStateProvider missing");
  return v;
};
