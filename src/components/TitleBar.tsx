import { useEffect, useState } from "react";
import { Icon, Logo } from "./Icon";
import { isTauri, appWindow } from "../tauri";

export function TitleBar({ onSearch }: { onSearch: () => void }) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = appWindow();
    if (!win) return;
    let unlisten: (() => void) | undefined;
    win.isMaximized().then(setMaximized).catch(() => {});
    win.onResized(() => win.isMaximized().then(setMaximized).catch(() => {})).then((u) => (unlisten = u));
    return () => unlisten?.();
  }, []);

  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="brand" data-tauri-drag-region>
        <Logo />
        <span data-tauri-drag-region>DB<b>Hub</b></span>
      </div>
      <div className="center" data-tauri-drag-region>
        <button className="search" onClick={onSearch}>
          <Icon name="search" size={14} />
          <span>Buscar tabelas, consultas ou comandos</span>
          <span className="kbd">Ctrl K</span>
        </button>
      </div>
      <div className="right">
        <span className="pill">
          <span className="dot off" />
          Nenhuma conexão ativa
        </span>
        {isTauri() && (
          <>
            <button className="ib" aria-label="Minimizar" onClick={() => appWindow()?.minimize()}>
              <Icon name="minus" />
            </button>
            <button className="ib" aria-label={maximized ? "Restaurar" : "Maximizar"} onClick={() => appWindow()?.toggleMaximize()}>
              <Icon name={maximized ? "stop" : "square"} />
            </button>
            <button className="ib close" aria-label="Fechar" onClick={() => appWindow()?.close()}>
              <Icon name="x" />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
