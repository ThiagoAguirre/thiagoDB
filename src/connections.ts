import type { ConnConfig } from "./api";
import type { DbKind } from "./db";

export type Ambiente = "producao" | "homologacao" | "local";

export const AMBIENTES: Record<Ambiente, { label: string; border: string; color: string }> = {
  producao: { label: "PRODUÇÃO", border: "#7A1C22", color: "#FF5A64" },
  homologacao: { label: "HOMOLOGAÇÃO", border: "#6B4A0E", color: "#FBBF24" },
  local: { label: "LOCAL", border: "#1E3A75", color: "#60A5FA" },
};

export interface SavedConnection {
  id: string;
  name: string;
  ambiente: Ambiente;
  config: ConnConfig;
  lastUsed?: number;
}

export const DEFAULT_PORT: Partial<Record<DbKind, number>> = {
  postgres: 5432,
  mysql: 3306,
  sqlserver: 1433,
  redis: 6379,
};

export function emptyConfig(kind: DbKind = "postgres"): ConnConfig {
  return { kind, host: "localhost", port: DEFAULT_PORT[kind] ?? null, user: "", password: "", database: "", file: "", ssl: false };
}

const SCHEMES: Record<string, DbKind> = {
  postgres: "postgres",
  postgresql: "postgres",
  mysql: "mysql",
  mariadb: "mysql",
  sqlserver: "sqlserver",
  mssql: "sqlserver",
  sqlite: "sqlite",
  redis: "redis",
};

/**
 * Lê strings de conexão comuns:
 *  postgresql://user:senha@host:5432/banco?sslmode=require
 *  mysql://user:senha@host:3306/banco
 *  sqlserver://host:1433;database=banco;user=sa;password=...
 *  Server=host,1433;Database=banco;User Id=sa;Password=...   (ADO.NET)
 *  sqlite:///caminho/arquivo.db   ou um caminho terminado em .db/.sqlite
 */
export function parseConnString(input: string): ConnConfig | null {
  const s = input.trim();
  if (!s) return null;

  if (/\.(db|sqlite3?|db3)$/i.test(s) && !s.includes("://")) {
    return { ...emptyConfig("sqlite"), host: "", port: null, file: s };
  }

  const scheme = s.match(/^([a-z][a-z0-9+.-]*):\/\//i)?.[1]?.toLowerCase();
  if (!scheme) return parseAdoNet(s);
  const kind = SCHEMES[scheme.replace(/\+.*$/, "")];
  if (!kind) return null;

  if (kind === "sqlite") {
    const file = decodeURIComponent(s.replace(/^sqlite:\/\//i, "").replace(/^\/(?=[A-Za-z]:)/, ""));
    return { ...emptyConfig("sqlite"), host: "", port: null, file };
  }

  if (kind === "sqlserver" && s.includes(";")) {
    const [head, ...rest] = s.replace(/^[a-z]+:\/\//i, "").split(";");
    const cfg = parseAdoNet(rest.join(";")) ?? emptyConfig("sqlserver");
    const [host, port] = head.split(":");
    return { ...cfg, kind, host: host || cfg.host, port: port ? Number(port) : cfg.port };
  }

  let url: URL;
  try {
    url = new URL(s.replace(/^[^:]+:/, "http:"));
  } catch {
    return null;
  }
  const q = url.searchParams;
  const ssl = ["require", "verify-ca", "verify-full"].includes(q.get("sslmode") ?? "") || q.get("ssl") === "true" || q.get("encrypt") === "true";
  return {
    kind,
    host: decodeURIComponent(url.hostname) || "localhost",
    port: url.port ? Number(url.port) : DEFAULT_PORT[kind] ?? null,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    file: "",
    ssl,
  };
}

function parseAdoNet(s: string): ConnConfig | null {
  const parts = Object.fromEntries(
    s
      .split(";")
      .map((p) => p.split("="))
      .filter((kv) => kv.length >= 2)
      .map(([k, ...v]) => [k.trim().toLowerCase().replace(/\s+/g, " "), v.join("=").trim()]),
  );
  const server = parts["server"] ?? parts["data source"] ?? parts["address"];
  if (!server) return null;
  const [host, port] = server.replace(/^tcp:/i, "").split(/[,:]/);
  return {
    ...emptyConfig("sqlserver"),
    host,
    port: port ? Number(port) : 1433,
    database: parts["database"] ?? parts["initial catalog"] ?? "",
    user: parts["user id"] ?? parts["uid"] ?? parts["user"] ?? "",
    password: parts["password"] ?? parts["pwd"] ?? "",
    ssl: (parts["encrypt"] ?? "").toLowerCase() === "true",
  };
}

/** Texto curto que identifica o destino: usuario@host:porta ou o arquivo. */
export function describeTarget(c: ConnConfig): string {
  if (c.kind === "sqlite") return c.file || "arquivo não definido";
  const port = c.port ?? DEFAULT_PORT[c.kind];
  return `${c.user ? c.user + "@" : ""}${c.host || "localhost"}${port ? ":" + port : ""}`;
}

/** Sugere um nome para a conexão a partir da configuração. */
export function suggestName(c: ConnConfig): string {
  if (c.kind === "sqlite") return c.file.split(/[\\/]/).pop() || "SQLite";
  return c.database ? `${c.database} · ${c.host || "localhost"}` : c.host || "localhost";
}

/** Aspas de identificador por dialeto. */
export function quoteIdent(kind: DbKind, name: string): string {
  if (kind === "mysql") return "`" + name.replace(/`/g, "``") + "`";
  if (kind === "sqlserver") return "[" + name.replace(/]/g, "]]") + "]";
  return '"' + name.replace(/"/g, '""') + '"';
}

export function qualified(kind: DbKind, schema: string, name: string): string {
  if (kind === "sqlite" && schema === "main") return quoteIdent(kind, name);
  return `${quoteIdent(kind, schema)}.${quoteIdent(kind, name)}`;
}

/** SELECT paginado no dialeto do banco. */
export function pagedSelect(kind: DbKind, table: string, where: string, limit: number, offset: number): string {
  const w = where.trim() ? ` WHERE ${where.trim()}` : "";
  if (kind === "sqlserver") {
    return `SELECT * FROM ${table}${w} ORDER BY (SELECT NULL) OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`;
  }
  return `SELECT * FROM ${table}${w} LIMIT ${limit} OFFSET ${offset}`;
}

/** Comando que altera dados ou estrutura (pede confirmação em produção). */
export function isWriteStatement(sql: string): boolean {
  const clean = sql
    .replace(/--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/'(?:[^']|'')*'/g, "''");
  return /\b(insert|update|delete|merge|drop|alter|truncate|create|grant|revoke|replace)\b/i.test(clean);
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}
