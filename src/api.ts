import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./tauri";
import type { DbKind } from "./db";

/** Espelha `ConnConfig` do backend Rust. */
export interface ConnConfig {
  kind: DbKind;
  host: string;
  port?: number | null;
  user: string;
  password: string;
  database: string;
  file: string;
  ssl: boolean;
}

export interface ServerInfo {
  version: string;
  latencyMs: number;
}

export interface ResultSet {
  columns: string[];
  rows: (string | null)[][];
  rowsAffected: number | null;
  truncated: boolean;
}

export interface QueryOutput {
  results: ResultSet[];
  elapsedMs: number;
}

export interface DbObject {
  schema: string;
  name: string;
  kind: "table" | "view";
  rows: number | null;
}

export interface ColumnInfo {
  name: string;
  dataType: string;
  nullable: boolean;
  default: string | null;
  primaryKey: boolean;
}

function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    return Promise.reject(new Error("Conexões com bancos só funcionam no app desktop (npm run tauri dev)."));
  }
  return invoke<T>(cmd, args).catch((e) => {
    throw new Error(typeof e === "string" ? e : e?.message ?? String(e));
  });
}

export const api = {
  testConnection: (config: ConnConfig) => call<ServerInfo>("test_connection", { config }),
  connect: (config: ConnConfig) => call<{ sessionId: string; info: ServerInfo }>("connect", { config }),
  disconnect: (sessionId: string) => call<void>("disconnect", { sessionId }),
  runQuery: (sessionId: string, sql: string) => call<QueryOutput>("run_query", { sessionId, sql }),
  listObjects: (sessionId: string) => call<DbObject[]>("list_objects", { sessionId }),
  listColumns: (sessionId: string, schema: string, table: string) => call<ColumnInfo[]>("list_columns", { sessionId, schema, table }),
  loadConnections: () => (isTauri() ? call<unknown>("load_connections") : Promise.resolve(JSON.parse(localStorage.getItem("dbhub.connections") ?? "[]"))),
  saveConnections: (data: unknown) =>
    isTauri() ? call<void>("save_connections", { data }) : Promise.resolve(localStorage.setItem("dbhub.connections", JSON.stringify(data))),
};
