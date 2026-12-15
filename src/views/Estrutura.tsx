import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { Explorer } from "../components/Explorer";
import { api, type ColumnInfo, type DbObject } from "../api";
import { useStore } from "../store";

/** Colunas, tipos, nulos, padrão e chave primária da tabela escolhida. */
export function Estrutura({ onNewConnection, onOpenObject }: { onNewConnection: () => void; onOpenObject: (connId: string, obj: DbObject) => void }) {
  const { selected, live } = useStore();
  const sessionId = selected ? live[selected.connId]?.sessionId : undefined;
  const obj = selected?.object;
  const [cols, setCols] = useState<ColumnInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCols(null);
    setError(null);
    if (!obj || !sessionId) return;
    api.listColumns(sessionId, obj.schema, obj.name).then(setCols).catch((e) => setError((e as Error).message));
  }, [sessionId, obj]);

  return (
    <>
      <Explorer onNewConnection={onNewConnection} onOpenObject={onOpenObject} />
      <main className="editor-main">
        {!obj ? (
          <div className="results-empty" style={{ flexDirection: "column", gap: 10 }}>
            <Icon name="structure" size={28} style={{ strokeWidth: 1.25 }} />
            Escolha uma tabela no explorer para ver a estrutura.
          </div>
        ) : (
          <>
            <div className="toolbar" style={{ gap: 10 }}>
              <Icon name={obj.kind === "view" ? "eyeView" : "table"} style={{ color: "#60A5FA" }} />
              <span style={{ fontWeight: 600, fontSize: 14 }}>{obj.name}</span>
              <span className="mono" style={{ color: "var(--text-2)", fontSize: 12 }}>{obj.schema}</span>
              <div style={{ flex: 1 }} />
              {cols && <span style={{ color: "var(--text-2)", fontSize: 12 }}>{cols.length} colunas</span>}
            </div>
            {error && <div className="banner err" style={{ margin: 12 }}>{error}</div>}
            {cols ? (
              <div className="gridwrap">
                <table className="tb">
                  <thead>
                    <tr>
                      <th className="rn">#</th>
                      <th>Coluna</th>
                      <th>Tipo</th>
                      <th>Nulo</th>
                      <th>Padrão</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cols.map((c, i) => (
                      <tr key={c.name}>
                        <td className="rn">{i + 1}</td>
                        <td style={{ fontFamily: "var(--font-ui)", fontSize: 12.5 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            {c.primaryKey && <span title="Chave primária" style={{ color: "#FBBF24", display: "inline-flex" }}><Icon name="key" size={12} /></span>}
                            {c.name}
                          </span>
                        </td>
                        <td style={{ color: "#60A5FA" }}>{c.dataType}</td>
                        <td style={{ color: c.nullable ? "var(--text-2)" : "var(--text)" }}>{c.nullable ? "sim" : "NOT NULL"}</td>
                        <td className={c.default == null ? "null" : undefined}>{c.default ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              !error && (
                <div className="results-empty">
                  {sessionId ? <span className="spin" /> : null}
                  {sessionId ? "Carregando…" : "Conexão fechada. Clique na conexão no explorer para reconectar."}
                </div>
              )
            )}
          </>
        )}
      </main>
    </>
  );
}
