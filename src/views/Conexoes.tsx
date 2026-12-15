import { useState } from "react";
import { Icon } from "../components/Icon";
import { Confirm } from "../components/Confirm";
import { DbBadge } from "../db";
import { AMBIENTES, describeTarget, type SavedConnection } from "../connections";
import { useStore } from "../store";

export function EnvTag({ c }: { c: SavedConnection }) {
  const a = AMBIENTES[c.ambiente];
  return (
    <span className="envtag" style={{ borderColor: a.border, color: a.color }}>
      {a.label}
    </span>
  );
}

export function quando(ts?: number): string {
  if (!ts) return "nunca";
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

/** Lista de conexões salvas, com conectar / editar / excluir. */
export function Conexoes({ onNew, onEdit, onOpen }: { onNew: () => void; onEdit: (c: SavedConnection) => void; onOpen: (c: SavedConnection) => void }) {
  const { saved, live, remove, disconnect } = useStore();
  const [removing, setRemoving] = useState<SavedConnection | null>(null);
  return (
    <main className="page">
      <div className="page-inner">
        <div className="page-head">
          <div>
            <h1>Conexões</h1>
            <p>{saved.length ? `${saved.length} conexão(ões) salva(s)` : "Nenhuma conexão salva ainda."}</p>
          </div>
          <button className="btn pri" onClick={onNew}>
            <Icon name="plus" />
            Nova conexão
          </button>
        </div>
        {saved.length > 0 && (
          <section className="card">
            {saved.map((c) => {
              const st = live[c.id];
              return (
                <div className="row" key={c.id}>
                  <DbBadge kind={c.config.kind} size={32} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
                      {c.name}
                      <EnvTag c={c} />
                      {st?.status === "connected" && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#4ADE80" }}>
                          <span className="dot" style={{ background: "var(--ok)" }} />
                          Conectado{st.info ? ` · ${st.info.version.split(" ")[0]}` : ""}
                        </span>
                      )}
                      {st?.status === "error" && <span style={{ fontSize: 12, color: "#FF6B6B" }}>Falhou</span>}
                    </div>
                    <div className="mono" style={{ fontSize: 11.5, color: "var(--text-2)", marginTop: 2 }}>
                      {describeTarget(c.config)}
                      {c.config.database ? ` / ${c.config.database}` : ""}
                    </div>
                    {st?.status === "error" && <div style={{ fontSize: 12, color: "#FF8A8A", marginTop: 4, whiteSpace: "pre-wrap" }}>{st.error}</div>}
                  </div>
                  <span style={{ fontSize: 12, color: "var(--text-2)" }}>{quando(c.lastUsed)}</span>
                  <button className="ib" aria-label={`Editar ${c.name}`} title="Editar" onClick={() => onEdit(c)}>
                    <Icon name="edit" size={14} />
                  </button>
                  <button
                    className="ib"
                    aria-label={`Excluir ${c.name}`}
                    title="Excluir"
                    onClick={() => setRemoving(c)}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                  {st?.status === "connected" ? (
                    <>
                      <button className="btn gh" style={{ height: 30 }} onClick={() => disconnect(c.id)}>Desconectar</button>
                      <button className="btn" style={{ height: 30 }} onClick={() => onOpen(c)}>Abrir</button>
                    </>
                  ) : (
                    <button className="btn" style={{ height: 30 }} disabled={st?.status === "connecting" || c.config.kind === "redis"} onClick={() => onOpen(c)}>
                      {st?.status === "connecting" ? "Conectando…" : "Conectar"}
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        )}
      </div>
      {removing && (
        <Confirm
          title="Excluir conexão?"
          confirmLabel="Excluir"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            remove(removing.id);
            setRemoving(null);
          }}
        >
          A conexão <b>{removing.name}</b> será removida da lista. O banco de dados não é alterado.
        </Confirm>
      )}
    </main>
  );
}
