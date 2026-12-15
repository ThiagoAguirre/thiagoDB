import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { SqlEditor, type CursorPos } from "../components/SqlEditor";
import type { ViewId } from "../nav";

interface QueryTab {
  id: string;
  name: string;
  text: string;
  dirty: boolean;
}

const EXEMPLO = `-- Bem-vindo ao Editor SQL do DBHub
-- Conecte-se a um banco para executar (Ctrl + Enter).
SELECT
  c.id,
  c.nome,
  COUNT(p.id)        AS total_pedidos,
  SUM(p.valor_total) AS faturamento
FROM clientes c
JOIN pedidos p ON p.cliente_id = c.id
WHERE p.status = 'pago'
GROUP BY c.id, c.nome
ORDER BY faturamento DESC
LIMIT 100;
`;

type ResultTab = "resultados" | "mensagens" | "plano" | "historico";
const RESULT_TABS: { id: ResultTab; label: string }[] = [
  { id: "resultados", label: "Resultados" },
  { id: "mensagens", label: "Mensagens" },
  { id: "plano", label: "Plano de execução" },
  { id: "historico", label: "Histórico" },
];

let seq = 1;

export function EditorSql({ go, onCursor }: { go: (v: ViewId) => void; onCursor: (p: CursorPos | undefined) => void }) {
  const [tabs, setTabs] = useState<QueryTab[]>([{ id: "q1", name: "Query 1", text: EXEMPLO, dirty: false }]);
  const [active, setActive] = useState("q1");
  const [explorerOpen, setExplorerOpen] = useState(true);
  const [resultTab, setResultTab] = useState<ResultTab>("resultados");
  const [messages, setMessages] = useState<string[]>([]);
  const [editorHeight, setEditorHeight] = useState(330);

  const current = tabs.find((t) => t.id === active) ?? tabs[0];

  const newTab = useCallback(() => {
    seq += 1;
    const id = `q${seq}`;
    setTabs((ts) => [...ts, { id, name: `Query ${seq}`, text: "", dirty: false }]);
    setActive(id);
  }, []);

  const closeTab = (id: string) => {
    setTabs((ts) => {
      if (ts.length === 1) return ts;
      const i = ts.findIndex((t) => t.id === id);
      const next = ts.filter((t) => t.id !== id);
      if (id === active) setActive(next[Math.max(0, i - 1)].id);
      return next;
    });
  };

  const run = useCallback(() => {
    const hora = new Date().toLocaleTimeString("pt-BR");
    setMessages((m) => [`[${hora}] Nenhuma conexão ativa. A execução de consultas chega no passo 2 do plano.`, ...m]);
    setResultTab("mensagens");
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "t") {
        e.preventDefault();
        newTab();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      onCursor(undefined);
    };
  }, [newTab, onCursor]);

  // Arrastar o divisor entre editor e resultados.
  const drag = useRef<{ y: number; h: number } | null>(null);
  const onSplitDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, h: editorHeight };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onSplitMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    setEditorHeight(Math.min(Math.max(drag.current.h + e.clientY - drag.current.y, 120), window.innerHeight - 260));
  };

  return (
    <>
      <aside className={`explorer${explorerOpen ? "" : " collapsed"}`} aria-label="Explorer">
        <div className="panel-head">
          <span className="lbl">Explorer</span>
          <div style={{ display: "flex", gap: 2 }}>
            <button className="ib" aria-label="Atualizar" style={{ width: 28, height: 28 }}>
              <Icon name="refresh" size={14} />
            </button>
            <button className="ib" aria-label="Recolher painel" style={{ width: 28, height: 28 }} onClick={() => setExplorerOpen(false)}>
              <Icon name="collapse" size={14} />
            </button>
          </div>
        </div>
        <div style={{ padding: "10px 10px 6px" }}>
          <label className="filter">
            <Icon name="search" size={14} />
            <input aria-label="Filtrar objetos" placeholder="Filtrar objetos" />
          </label>
        </div>
        <div className="explorer-empty">
          <Icon name="database" size={28} style={{ strokeWidth: 1.25 }} />
          <span>Nenhuma conexão aberta. Bancos, schemas e tabelas aparecem aqui quando você se conectar.</span>
          <button className="btn pri" style={{ height: 30 }} onClick={() => go("conexoes")}>
            <Icon name="plus" size={14} />
            Nova conexão
          </button>
        </div>
      </aside>

      <main className="editor-main">
        <div role="tablist" aria-label="Consultas abertas" className="tabs">
          {!explorerOpen && (
            <button className="ib" aria-label="Mostrar explorer" style={{ alignSelf: "center", margin: "0 4px" }} onClick={() => setExplorerOpen(true)}>
              <Icon name="collapse" size={14} style={{ transform: "scaleX(-1)" }} />
            </button>
          )}
          {tabs.map((t) => (
            <div
              key={t.id}
              role="tab"
              tabIndex={0}
              aria-selected={t.id === current.id}
              className="tab"
              onClick={() => setActive(t.id)}
              onAuxClick={(e) => e.button === 1 && closeTab(t.id)}
            >
              <Icon name="terminal" size={14} style={{ color: t.id === current.id ? "#FF5A64" : undefined }} />
              {t.name}
              {t.dirty && <span className="dot" style={{ background: "var(--text)", width: 6, height: 6 }} aria-label="Não salvo" />}
              {tabs.length > 1 && (
                <span
                  className="tab-x"
                  role="button"
                  aria-label={`Fechar ${t.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(t.id);
                  }}
                >
                  <Icon name="x" size={12} />
                </span>
              )}
            </div>
          ))}
          <button className="ib" aria-label="Nova consulta" title="Nova consulta (Ctrl T)" style={{ alignSelf: "center", marginLeft: 4 }} onClick={newTab}>
            <Icon name="plus" />
          </button>
        </div>

        <div className="toolbar">
          <button className="btn pri" onClick={run}>
            <Icon name="play" size={12} filled />
            Executar
            <span style={{ fontSize: 11, opacity: 0.75, fontWeight: 500 }}>Ctrl ↵</span>
          </button>
          <button className="btn" onClick={run}>Executar seleção</button>
          <button className="btn gh" disabled>
            <Icon name="stop" size={14} />
            Parar
          </button>
          <div className="vsep" />
          <button className="btn gh" disabled title="Chega no passo 2">
            <Icon name="format" size={14} />
            Formatar
          </button>
          <button className="btn gh" disabled title="Chega no passo 2">
            <Icon name="explain" size={14} />
            Explicar
          </button>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={() => go("conexoes")}>
            <span className="dot off" />
            Selecionar conexão
            <Icon name="chevronDown" size={14} style={{ color: "var(--text-2)" }} />
          </button>
        </div>

        <div className="code" style={{ height: editorHeight }}>
          <SqlEditor
            docId={current.id}
            initialDoc={current.text}
            onRun={run}
            onCursor={onCursor}
            onChange={(id, text) => setTabs((ts) => ts.map((t) => (t.id === id ? { ...t, text, dirty: true } : t)))}
          />
        </div>

        <div className="splitter" onPointerDown={onSplitDown} onPointerMove={onSplitMove} onPointerUp={() => (drag.current = null)}>
          <span />
        </div>

        <section className="results" aria-label="Resultados">
          <div className="rtabs">
            {RESULT_TABS.map((r) => (
              <button key={r.id} className={`rtab${resultTab === r.id ? " on" : ""}`} onClick={() => setResultTab(r.id)}>
                {r.label}
                {r.id === "mensagens" && messages.length > 0 && (
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-2)", marginLeft: 6 }}>{messages.length}</span>
                )}
              </button>
            ))}
            <div style={{ flex: 1 }} />
            <button className="btn gh" style={{ height: 28 }} disabled>
              <Icon name="copy" size={14} />
              Copiar
            </button>
            <button className="btn" style={{ height: 28 }} disabled>
              <Icon name="download" size={14} />
              Exportar
            </button>
          </div>
          {resultTab === "mensagens" && messages.length > 0 ? (
            <div className="mono" style={{ flex: 1, overflow: "auto", padding: "10px 14px", fontSize: 12, lineHeight: "20px", color: "var(--text-3)", userSelect: "text" }}>
              {messages.map((m, i) => (
                <div key={i} style={{ color: i === 0 ? "#FBBF24" : undefined }}>{m}</div>
              ))}
            </div>
          ) : (
            <div className="results-empty">
              <Icon name="grid" size={16} />
              Execute uma consulta para ver os resultados aqui.
            </div>
          )}
        </section>
      </main>
    </>
  );
}
