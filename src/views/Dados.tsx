import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { Explorer } from "../components/Explorer";
import { ResultGrid, toTsv } from "../components/ResultGrid";
import { api, type DbObject, type QueryOutput } from "../api";
import { pagedSelect, qualified } from "../connections";
import { useStore } from "../store";

const PAGE = 100;

/** Navega pelos dados de uma tabela, com filtro WHERE e paginação. */
export function Dados({ onNewConnection, onOpenObject }: { onNewConnection: () => void; onOpenObject: (connId: string, obj: DbObject) => void }) {
  const { selected, saved, live } = useStore();
  const conn = saved.find((c) => c.id === selected?.connId);
  const sessionId = selected ? live[selected.connId]?.sessionId : undefined;
  const [where, setWhere] = useState("");
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState(0);
  const [out, setOut] = useState<QueryOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const obj = selected?.object;
  const table = conn && obj ? qualified(conn.config.kind, obj.schema, obj.name) : "";

  const load = useCallback(async () => {
    if (!conn || !obj || !sessionId) return;
    setLoading(true);
    setError(null);
    try {
      setOut(await api.runQuery(sessionId, pagedSelect(conn.config.kind, table, applied, PAGE, page * PAGE)));
    } catch (e) {
      setError((e as Error).message);
      setOut(null);
    } finally {
      setLoading(false);
    }
  }, [conn, obj, sessionId, table, applied, page]);

  useEffect(() => {
    setPage(0);
    setWhere("");
    setApplied("");
  }, [selected?.connId, obj?.schema, obj?.name]);

  useEffect(() => {
    load();
  }, [load]);

  const set = out?.results.find((r) => r.columns.length > 0);
  const hasNext = (set?.rows.length ?? 0) === PAGE;

  return (
    <>
      <Explorer onNewConnection={onNewConnection} onOpenObject={onOpenObject} />
      <main className="editor-main">
        {!obj || !conn ? (
          <div className="results-empty" style={{ flexDirection: "column", gap: 10 }}>
            <Icon name="grid" size={28} style={{ strokeWidth: 1.25 }} />
            Escolha uma tabela no explorer para ver os dados.
          </div>
        ) : (
          <>
            <div className="toolbar" style={{ gap: 10 }}>
              <Icon name={obj.kind === "view" ? "eyeView" : "table"} style={{ color: "#60A5FA" }} />
              <span style={{ fontWeight: 600, fontSize: 14 }}>{obj.name}</span>
              <span className="mono" style={{ color: "var(--text-2)", fontSize: 12 }}>{obj.schema}</span>
              <div className="vsep" />
              <label className="filter" style={{ flex: 1, maxWidth: 520, background: "var(--main)" }}>
                <span className="mono" style={{ fontSize: 11.5, color: "#FF5A64" }}>WHERE</span>
                <input
                  className="mono"
                  aria-label="Filtro WHERE"
                  placeholder="ex.: status = 'pago' AND valor > 100"
                  value={where}
                  onChange={(e) => setWhere(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setPage(0);
                      setApplied(where);
                    }
                  }}
                />
              </label>
              <button className="btn" onClick={() => (setPage(0), setApplied(where))}>Filtrar</button>
              <div style={{ flex: 1 }} />
              <button className="btn gh" aria-label="Recarregar" onClick={load} disabled={loading}>
                <Icon name="refresh" size={14} />
              </button>
              <button className="btn gh" disabled={!set} onClick={() => set && navigator.clipboard.writeText(toTsv(set))}>
                <Icon name="copy" size={14} />
                Copiar
              </button>
            </div>
            {error && <div className="banner err" style={{ margin: 12 }}>{error}</div>}
            {set ? (
              <ResultGrid key={`${table}-${page}-${applied}`} set={set} offset={page * PAGE} />
            ) : (
              !error && (
                <div className="results-empty">
                  {loading ? <span className="spin" /> : <Icon name="grid" size={16} />}
                  {loading ? "Carregando…" : sessionId ? "Sem dados." : "Conexão fechada. Clique na conexão no explorer para reconectar."}
                </div>
              )
            )}
            <footer style={{ height: 40, flex: "none", display: "flex", alignItems: "center", gap: 8, padding: "0 12px", borderTop: "1px solid var(--border-soft)", fontSize: 12, color: "var(--text-2)" }}>
              {set && (
                <span>
                  Linhas {(page * PAGE + 1).toLocaleString("pt-BR")}–{(page * PAGE + set.rows.length).toLocaleString("pt-BR")}
                  {out && ` · ${out.elapsedMs} ms`}
                </span>
              )}
              <div style={{ flex: 1 }} />
              <span style={{ marginRight: 4 }}>Edição de células chega em uma próxima etapa</span>
              <button className="btn" style={{ height: 28 }} disabled={page === 0 || loading} onClick={() => setPage((p) => p - 1)}>
                Anterior
              </button>
              <span className="mono">pág. {page + 1}</span>
              <button className="btn" style={{ height: 28 }} disabled={!hasNext || loading} onClick={() => setPage((p) => p + 1)}>
                Próxima
              </button>
            </footer>
          </>
        )}
      </main>
    </>
  );
}
