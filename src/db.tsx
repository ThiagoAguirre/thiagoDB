/** Tipos de banco suportados pelo DBHub e suas cores no design. */
export type DbKind = "postgres" | "mysql" | "sqlite" | "sqlserver" | "redis";

export const DB_KINDS: Record<DbKind, { label: string; short: string; bg: string; fg: string }> = {
  postgres: { label: "PostgreSQL", short: "PG", bg: "#13254A", fg: "#60A5FA" },
  mysql: { label: "MySQL", short: "MY", bg: "#3A2A0C", fg: "#FBBF24" },
  sqlserver: { label: "SQL Server", short: "MS", bg: "#3A1218", fg: "#FF5A64" },
  sqlite: { label: "SQLite", short: "SL", bg: "#1E2738", fg: "#CBD5E1" },
  redis: { label: "Redis", short: "RD", bg: "#3A1218", fg: "#FF5A64" },
};

export function DbBadge({ kind, size = 18 }: { kind: DbKind; size?: number }) {
  const k = DB_KINDS[kind];
  return (
    <span className="dbbadge" style={{ width: size, height: size, background: k.bg, color: k.fg, fontSize: size >= 24 ? 10 : 9 }}>
      {k.short}
    </span>
  );
}
