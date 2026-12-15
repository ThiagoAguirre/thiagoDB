import { Icon } from "../components/Icon";
import { DbBadge, DB_KINDS, type DbKind } from "../db";
import type { ViewId } from "../nav";

function saudacao(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export function Inicio({ go }: { go: (v: ViewId) => void }) {
  return (
    <main className="page">
      <div className="page-inner">
        <div className="page-head">
          <div>
            <h1>{saudacao()}, Thiago</h1>
            <p>Comece criando sua primeira conexão.</p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn pri" onClick={() => go("conexoes")}>
              <Icon name="plus" />
              Nova conexão
            </button>
            <button className="btn" onClick={() => go("docker")}>
              <Icon name="box" />
              Conectar via Docker
            </button>
            <button className="btn gh" onClick={() => go("importar")}>
              <Icon name="download" />
              Importar conexões
            </button>
          </div>
        </div>

        <section className="empty" aria-label="Primeiros passos">
          <Logo48 />
          <div>
            <h2>Nenhuma conexão por aqui ainda</h2>
            <p>
              Cole uma string de conexão e o DBHub identifica o banco, o host e as credenciais para você. Também dá para começar
              pelos containers que já estão rodando.
            </p>
          </div>
          <div className="tools">
            <button className="tool" onClick={() => go("conexoes")}>
              <span className="ti" style={{ background: "#2A1219", color: "#FF3945" }}>
                <Icon name="link" />
              </span>
              <b>Colar string de conexão</b>
              <small>postgresql://, mysql://, sqlserver://, redis://</small>
            </button>
            <button className="tool" onClick={() => go("docker")}>
              <span className="ti" style={{ background: "#13254A", color: "#60A5FA" }}>
                <Icon name="box" />
              </span>
              <b>Encontrar bancos no Docker</b>
              <small>Detecta containers de banco em execução</small>
            </button>
            <button className="tool" onClick={() => go("conexoes")}>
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
      </div>
    </main>
  );
}

function Logo48() {
  return (
    <span style={{ color: "var(--text-2)" }}>
      <Icon name="database" size={40} style={{ strokeWidth: 1.25 }} />
    </span>
  );
}
