import { useEffect, useState } from "react";
import { getAppInfo, type AppInfo } from "../tauri";
import { useActive } from "../store";
import { DB_KINDS } from "../db";
import { describeTarget } from "../connections";

const OS_LABEL: Record<string, string> = { linux: "Linux", windows: "Windows", macos: "macOS" };

export function StatusBar({ cursor }: { cursor?: { line: number; col: number } }) {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const { conn, state } = useActive();
  useEffect(() => {
    getAppInfo().then(setInfo).catch(() => {});
  }, []);

  return (
    <footer className="statusbar">
      {conn && state?.status === "connected" ? (
        <>
          <span>
            <span className="dot" style={{ background: "var(--ok)" }} />
            {describeTarget(conn.config)}
          </span>
          {state.info && <span>Latência {state.info.latencyMs} ms</span>}
        </>
      ) : (
        <span>
          <span className="dot off" />
          Sem conexão
        </span>
      )}
      <span style={{ marginLeft: "auto" }} />
      {cursor && <span>Ln {cursor.line}, Col {cursor.col}</span>}
      {conn && <span>{DB_KINDS[conn.config.kind].label}</span>}
      <span>UTF-8</span>
      <span>{info ? `${OS_LABEL[info.os] ?? info.os} · v${info.version}` : "v0.1.0"}</span>
    </footer>
  );
}
