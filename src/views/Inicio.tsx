import { Icon } from "../components/Icon";
import { DbBadge, DB_KINDS, type DbKind } from "../db";
import { describeTarget, type SavedConnection } from "../connections";
import { useStore } from "../store";
import { EnvTag, quando } from "./Conexoes";
import type { ViewId } from "../nav";

function saudacao(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

interface Props {
  go: (v: ViewId) => void;
  onNewConnection: (mode?: "sqlite") => void;
  onOpen: (c: SavedConnection) => void;
}

export function Inicio({ go, onNewConnection, onOpen }: Props) {
  const { saved, live, history } = useStore();
  const recentes = [...saved].sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0)).slice(0, 5);
  const conectadas = Object.values(live).filter((l) => l.status === "connected").length;

  return (
    <main className="page">
      <div className="page-inner">
        <div className="page-head">
          <div>
            <h1>{saudacao()}, Thiago</h1>
            <p>
              {saved.length === 0
                ? "Comece criando sua primeira conexão."
                : `${saved.length} conexão(ões) salva(s) · ${conectadas} conectada(s) agora`}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn pri" onClick={() => onNewConnection()}>
              <Icon name="plus" />
              Nova conexão
            </button>
            <button className="btn" onClick={() => go("docker")}>
              <Icon name="box" />
              Conectar via Docker
            </button>
          </div>
        </div>

        {saved.length === 0 ? (
          <section className="empty" aria-label="Primeiros passos">
            <span style={{ color: "var(--text-2)" }}>
              <Icon name="database" size={40} style={{ strokeWidth: 1.25 }} />
            </span>
            <div>
              <h2>Nenhuma conexão por aqui ainda</h2>
              <p>
                Cole uma string de conexão e o DBHub identifica o banco, o host e as credenciais para você. Também dá para começar
                pelos containers que já estão rodando.
              </p>
            </div>
            <div className="tools">
              <button className="tool" onClick={() => onNewConnection()}>
                <span className="ti" style={{ background: "#2A1219", color: "#FF3945" }}>
                  <Icon name="link" />
                </span>
                <b>Colar string de conexão</b>
                <small>postgresql://, mysql://, sqlserver://</small>
              </button>
              <button className="tool" onClick={() => go("docker")}>
                <span className="ti" style={{ background: "#13254A", color: "#60A5FA" }}>
                  <Icon name="box" />
                </span>
                <b>Encontrar bancos no Docker</b>
                <small>Chega no passo 3</small>
              </button>
              <button className="tool" onClick={() => onNewConnection("sqlite")}>
                <span className="ti" style={{ background: "#1E2738", color: "#CBD5E1" }}>
                  <Icon name="file" />
                </span>
                <b>Abrir arquivo SQLite</b>
                <small>.db, .sqlite ou .sqlite3</small>
              </button>
            </div>
            <div className="chips" aria-label="Bancos suportados">
              {(Object.keys(DB_KINDS) as DbKind[]).map((k) => (
                <span className="chip" key={k}>
                  <DbBadge kind={k} size={24} />
                  {DB_KINDS[k].label}
                </span>
              ))}
            </div>
            <p style={{ margin: 0, color: "var(--text-2)", fontSize: 12.5 }}>
              Dica: <span className="kbd">Ctrl K</span> abre a paleta de comandos de qualquer tela.
            </p>
          </section>
        ) : (
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start" }}>
            <div style={{ flex: "3 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 20 }}>
              <section className="card" aria-label="Conexões recentes">
                <div className="ch">
                  <h2>Conexões recentes</h2>
                  <button className="btn gh" style={{ height: 28, fontSize: 12.5 }} onClick={() => go("conexoes")}>
                    Ver todas · {saved.length}
                  </button>
                </div>
                {recentes.map((c) => (
                  <div className="row" key={c.id}>
                    <DbBadge kind={c.config.kind} size={32} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
                        {c.name}
                        <EnvTag c={c} />
                        {live[c.id]?.status === "connected" && <span className="dot" style={{ background: "var(--ok)" }} title="Conectado" />}
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: "var(--text-2)", marginTop: 2 }}>{describeTarget(c.config)}</div>
                    </div>
                    <span style={{ fontSize: 12, color: "var(--text-2)" }}>{quando(c.lastUsed)}</span>
                    <button className="btn" style={{ height: 30 }} disabled={live[c.id]?.status === "connecting" || c.config.kind === "redis"} onClick={() => onOpen(c)}>
                      {live[c.id]?.status === "connecting" ? "Conectando…" : "Abrir"}
                    </button>
                  </div>
                ))}
              </section>
              <section className="card" aria-label="Consultas recentes">
                <div className="ch">
                  <h2>Consultas recentes</h2>
                </div>
                {history.length === 0 ? (
                  <div className="row" style={{ color: "var(--text-2)", fontSize: 12.5 }}>As consultas desta sessão aparecem aqui.</div>
                ) : (
                  history.slice(0, 5).map((h) => (
                    <div className="row" key={h.id}>
                      <Icon name="terminal" size={14} style={{ color: "var(--text-2)" }} />
                      <code className="mono" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }}>
                        {h.sql.replace(/\s+/g, " ")}
                      </code>
                      <span className="mono" style={{ fontSize: 11.5, color: h.error ? "#FF6B6B" : "var(--text-2)" }}>{h.error ? "erro" : `${h.elapsedMs} ms`}</span>
                      <span style={{ fontSize: 12, color: "var(--text-2)", width: 48, textAlign: "right" }}>
                        {new Date(h.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  ))
                )}
              </section>
            </div>
            <div style={{ flex: "2 1 340px", minWidth: 0 }}>
              <section className="card" aria-label="Ferramentas">
                <div className="ch">
                  <h2>Ferramentas</h2>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 10, padding: 14 }}>
                  <button className="tool" onClick={() => go("editor")}>
                    <Icon name="terminal" />
                    <b style={{ fontWeight: 500 }}>Editor SQL</b>
                    <span className="kbd">Ctrl T</span>
                  </button>
                  <button className="tool" onClick={() => go("dados")}>
                    <Icon name="grid" />
                    <b style={{ fontWeight: 500 }}>Dados da tabela</b>
                    <small>filtrar e paginar</small>
                  </button>
                  <button className="tool" onClick={() => go("estrutura")}>
                    <Icon name="structure" />
                    <b style={{ fontWeight: 500 }}>Estrutura</b>
                    <small>colunas e chaves</small>
                  </button>
                  <button className="tool" onClick={() => onNewConnection("sqlite")}>
                    <Icon name="file" />
                    <b style={{ fontWeight: 500 }}>Abrir SQLite</b>
                    <small>arquivo local</small>
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
