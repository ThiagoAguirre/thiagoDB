import { useCallback, useEffect, useState } from "react";
import { TitleBar } from "./components/TitleBar";
import { NavRail } from "./components/NavRail";
import { StatusBar } from "./components/StatusBar";
import { CommandPalette } from "./components/CommandPalette";
import type { CursorPos } from "./components/SqlEditor";
import { Inicio } from "./views/Inicio";
import { EditorSql } from "./views/EditorSql";
import { EmBreve } from "./views/EmBreve";
import { ALL_NAV, type ViewId } from "./nav";

export default function App() {
  const [view, setView] = useState<ViewId>("inicio");
  const [palette, setPalette] = useState(false);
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

  const item = ALL_NAV.find((i) => i.id === view)!;

  return (
    <div className="app">
      <TitleBar onSearch={() => setPalette(true)} />
      <div className="body">
        <NavRail active={view} onSelect={setView} />
        {view === "inicio" && <Inicio go={setView} />}
        {view === "editor" && <EditorSql go={setView} onCursor={onCursor} />}
        {view !== "inicio" && view !== "editor" && <EmBreve item={item} />}
      </div>
      <StatusBar cursor={view === "editor" ? cursor : undefined} />
      {palette && <CommandPalette onClose={() => setPalette(false)} onSelect={setView} />}
    </div>
  );
}
