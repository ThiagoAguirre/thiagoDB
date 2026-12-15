import { useEffect, useState } from "react";
import { getAppInfo, type AppInfo } from "../tauri";

const OS_LABEL: Record<string, string> = { linux: "Linux", windows: "Windows", macos: "macOS" };

export function StatusBar({ cursor }: { cursor?: { line: number; col: number } }) {
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    getAppInfo().then(setInfo).catch(() => {});
  }, []);

  return (
    <footer className="statusbar">
      <span>
        <span className="dot off" />
        Sem conexão
      </span>
      {cursor && <span style={{ marginLeft: "auto" }}>Ln {cursor.line}, Col {cursor.col}</span>}
      <span style={cursor ? undefined : { marginLeft: "auto" }}>UTF-8</span>
      <span>{info ? `${OS_LABEL[info.os] ?? info.os} · v${info.version}` : "v0.1.0"}</span>
    </footer>
  );
}
