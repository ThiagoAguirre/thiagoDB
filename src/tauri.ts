import { getCurrentWindow, type Window } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";

/** true quando rodando dentro do app desktop (e não no navegador, via `npm run dev`). */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function appWindow(): Window | null {
  return isTauri() ? getCurrentWindow() : null;
}

export interface AppInfo {
  version: string;
  os: string;
  arch: string;
}

export async function getAppInfo(): Promise<AppInfo | null> {
  if (!isTauri()) return null;
  return invoke<AppInfo>("app_info");
}
