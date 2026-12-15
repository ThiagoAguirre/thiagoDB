import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, type DbObject, type ServerInfo } from "./api";
import { newId, type SavedConnection } from "./connections";

export type ConnStatus = "connecting" | "connected" | "error";

export interface LiveConn {
  status: ConnStatus;
  sessionId?: string;
  info?: ServerInfo;
  error?: string;
  objects?: DbObject[];
  objectsError?: string;
}

export interface HistoryEntry {
  id: string;
  connId: string;
  sql: string;
  at: number;
  elapsedMs?: number;
  error?: string;
}

export interface SelectedObject {
  connId: string;
  object: DbObject;
}

interface Store {
  saved: SavedConnection[];
  loaded: boolean;
  live: Record<string, LiveConn>;
  activeId: string | null;
  selected: SelectedObject | null;
  history: HistoryEntry[];
  upsert: (c: SavedConnection) => void;
  remove: (id: string) => void;
  connect: (id: string, override?: SavedConnection) => Promise<boolean>;
  disconnect: (id: string) => void;
  setActive: (id: string | null) => void;
  refreshObjects: (id: string) => Promise<void>;
  select: (s: SelectedObject | null) => void;
  addHistory: (h: Omit<HistoryEntry, "id" | "at">) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<SavedConnection[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [live, setLive] = useState<Record<string, LiveConn>>({});
  const [activeId, setActive] = useState<string | null>(null);
  const [selected, select] = useState<SelectedObject | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const liveRef = useRef(live);
  liveRef.current = live;

  useEffect(() => {
    api
      .loadConnections()
      .then((d) => setSaved(Array.isArray(d) ? (d as SavedConnection[]) : []))
      .catch(() => setSaved([]))
      .finally(() => setLoaded(true));
  }, []);

  const persist = useCallback((next: SavedConnection[]) => {
    setSaved(next);
    api.saveConnections(next).catch((e) => console.error("Falha ao salvar conexões", e));
  }, []);

  const savedRef = useRef(saved);
  savedRef.current = saved;

  const upsert = useCallback(
    (c: SavedConnection) => {
      const cur = savedRef.current;
      persist(cur.some((x) => x.id === c.id) ? cur.map((x) => (x.id === c.id ? c : x)) : [...cur, c]);
    },
    [persist],
  );

  const patchLive = (id: string, p: Partial<LiveConn> | null) =>
    setLive((l) => {
      const next = { ...l };
      if (p === null) delete next[id];
      else next[id] = { ...(l[id] ?? { status: "connecting" }), ...p };
      return next;
    });

  const refreshObjects = useCallback(async (id: string) => {
    const sid = liveRef.current[id]?.sessionId;
    if (!sid) return;
    try {
      const objects = await api.listObjects(sid);
      patchLive(id, { objects, objectsError: undefined });
    } catch (e) {
      patchLive(id, { objectsError: (e as Error).message });
    }
  }, []);

  const disconnect = useCallback((id: string) => {
    const sid = liveRef.current[id]?.sessionId;
    if (sid) api.disconnect(sid).catch(() => {});
    patchLive(id, null);
    setActive((a) => (a === id ? null : a));
    select((s) => (s?.connId === id ? null : s));
  }, []);

  const connect = useCallback(
    async (id: string, override?: SavedConnection) => {
      const conn = override ?? savedRef.current.find((c) => c.id === id);
      if (!conn) return false;
      const prev = liveRef.current[id]?.sessionId;
      if (prev) api.disconnect(prev).catch(() => {});
      patchLive(id, { status: "connecting", error: undefined, sessionId: undefined, objects: undefined });
      try {
        const { sessionId, info } = await api.connect(conn.config);
        patchLive(id, { status: "connected", sessionId, info });
        setActive(id);
        const cur = savedRef.current;
        persist(cur.map((x) => (x.id === id ? { ...x, lastUsed: Date.now() } : x)));
        liveRef.current = { ...liveRef.current, [id]: { status: "connected", sessionId, info } };
        await refreshObjects(id);
        return true;
      } catch (e) {
        patchLive(id, { status: "error", error: (e as Error).message });
        return false;
      }
    },
    [persist, refreshObjects],
  );

  const remove = useCallback(
    (id: string) => {
      disconnect(id);
      persist(savedRef.current.filter((c) => c.id !== id));
    },
    [disconnect, persist],
  );

  const addHistory = useCallback((h: Omit<HistoryEntry, "id" | "at">) => {
    setHistory((list) => [{ ...h, id: newId(), at: Date.now() }, ...list].slice(0, 200));
  }, []);

  const value = useMemo<Store>(
    () => ({ saved, loaded, live, activeId, selected, history, upsert, remove, connect, disconnect, setActive, refreshObjects, select, addHistory }),
    [saved, loaded, live, activeId, selected, history, upsert, remove, connect, disconnect, refreshObjects, addHistory],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore fora do StoreProvider");
  return s;
}

/** Conexão ativa (salva + estado ao vivo), se houver. */
export function useActive() {
  const { saved, live, activeId } = useStore();
  const conn = saved.find((c) => c.id === activeId) ?? null;
  const state = activeId ? live[activeId] : undefined;
  return { conn, state, sessionId: state?.status === "connected" ? state.sessionId : undefined };
}
