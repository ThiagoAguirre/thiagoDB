import { useCallback, useEffect, useState } from "react";
import { TitleBar } from "./components/TitleBar";
import { NavRail } from "./components/NavRail";
import { StatusBar } from "./components/StatusBar";
import { CommandPalette } from "./components/CommandPalette";
import { ConnectionDialog } from "./components/ConnectionDialog";
import type { CursorPos } from "./components/SqlEditor";
import { Inicio } from "./views/Inicio";
import { EditorSql } from "./views/EditorSql";
import { Dados } from "./views/Dados";
import { Estrutura } from "./views/Estrutura";
import { Conexoes } from "./views/Conexoes";
import { EmBreve } from "./views/EmBreve";
import { ALL_NAV, type ViewId } from "./nav";
import { emptyConfig, type SavedConnection } from "./connections";
import { StoreProvider, useStore } from "./store";
import type { DbObject } from "./api";

type DialogState = { editing?: SavedConnection; preset?: ReturnType<typeof emptyConfig> } | null;

function Shell() {
  const { live, connect, setActive, select } = useStore();
  const [view, setView] = useState<ViewId>("inicio");
  const [palette, setPalette] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [cursor, setCursor] = useState<CursorPos | undefined>();
  const onCursor = useCallback((p: CursorPos | undefined) => setCursor(p), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const newConnection = (mode?: "sqlite") =>
    setDialog(mode === "sqlite" ? { preset: { ...emptyConfig("sqlite"), host: "", port: null } } : {});

  /** Abre a conexão (conectando se preciso) e vai para o editor. */
  const openConnection = async (c: SavedConnection) => {
    if (live[c.id]?.status === "connected") setActive(c.id);
    else if (!(await connect(c.id))) return;
    setView("editor");
  };

  const openObject = (connId: string, object: DbObject) => {
    setActive(connId);
    select({ connId, object });
    setView("dados");
  };

  const item = ALL_NAV.find((i) => i.id === view)!;
  const nc = () => newConnection();

  return (
    <div className="app">
      <TitleBar onSearch={() => setPalette(true)} />
      <div className="body">
        <NavRail active={view} onSelect={setView} />
        {view === "inicio" && <Inicio go={setView} onNewConnection={newConnection} onOpen={openConnection} />}
        {view === "conexoes" && <Conexoes onNew={nc} onEdit={(c) => setDialog({ editing: c })} onOpen={openConnection} />}
        {view === "editor" && <EditorSql onCursor={onCursor} onNewConnection={nc} onOpenObject={openObject} />}
        {view === "dados" && <Dados onNewConnection={nc} onOpenObject={openObject} />}
        {view === "estrutura" && <Estrutura onNewConnection={nc} onOpenObject={openObject} />}
        {!["inicio", "conexoes", "editor", "dados", "estrutura"].includes(view) && <EmBreve item={item} />}
      </div>
      <StatusBar cursor={view === "editor" ? cursor : undefined} />
      {palette && <CommandPalette onClose={() => setPalette(false)} onSelect={setView} />}
      {dialog && <ConnectionDialog editing={dialog.editing} preset={dialog.preset} onClose={() => setDialog(null)} onConnected={() => setView((v) => (v === "inicio" || v === "conexoes" ? "editor" : v))} />}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
