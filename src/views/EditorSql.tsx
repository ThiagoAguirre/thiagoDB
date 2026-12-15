import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { Icon } from "../components/Icon";
import { SqlEditor, type CompletionSchema, type CursorPos } from "../components/SqlEditor";
import { Explorer } from "../components/Explorer";
import { ConnectionPicker } from "../components/ConnectionPicker";
import { ResultGrid, toTsv } from "../components/ResultGrid";
import { Confirm } from "../components/Confirm";
import { api, type DbObject, type QueryOutput } from "../api";
import { isWriteStatement } from "../connections";
import { useActive, useStore } from "../store";
import type { DbKind } from "../db";

interface Message {
  at: number;
  text: string;
  level: "info" | "ok" | "err";
}

interface QueryTab {
  id: string;
  name: string;
  text: string;
  dirty: boolean;
  output?: QueryOutput;
  plan?: QueryOutput;
  setIndex: number;
}

const BOAS_VINDAS = `-- Bem-vindo ao Editor SQL do DBHub
-- Escolha uma conexão no botão à direita e execute com Ctrl + Enter.
-- Com um trecho selecionado, só ele é executado.

SELECT 1;
`;

type ResultTab = "resultados" | "mensagens" | "plano" | "historico";
const RESULT_TABS: { id: ResultTab; label: string }[] = [
  { id: "resultados", label: "Resultados" },
  { id: "mensagens", label: "Mensagens" },
  { id: "plano", label: "Plano de execução" },
  { id: "historico", label: "Histórico" },
];

const EXPLAIN: Record<DbKind, ((sql: string) => string) | null> = {
  postgres: (s) => `EXPLAIN ${s}`,
  mysql: (s) => `EXPLAIN ${s}`,
  sqlite: (s) => `EXPLAIN QUERY PLAN ${s}`,
  sqlserver: null,
  redis: null,
};

let seq = 1;

interface Props {
  onCursor: (p: CursorPos | undefined) => void;
  onNewConnection: () => void;
  onOpenObject: (connId: string, obj: DbObject) => void;
}

export function EditorSql({ onCursor, onNewConnection, onOpenObject }: Props) {
  const { history, addHistory } = useStore();
  const { conn, state, sessionId } = useActive();
  const [tabs, setTabs] = useState<QueryTab[]>([{ id: "q1", name: "Query 1", text: BOAS_VINDAS, dirty: false, setIndex: 0 }]);
  const [active, setActive] = useState("q1");
  const [resultTab, setResultTab] = useState<ResultTab>("resultados");
  const [messages, setMessages] = useState<Message[]>([]);
  const [editorHeight, setEditorHeight] = useState(300);
  const [running, setRunning] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const viewRef = useRef<EditorView | null>(null);

  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  const patchTab = (id: string, p: Partial<QueryTab>) => setTabs((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const log = (text: string, level: Message["level"] = "info") => setMessages((m) => [{ at: Date.now(), text, level }, ...m].slice(0, 500));

  const completion = useMemo<CompletionSchema | undefined>(() => {
    if (!state?.objects) return undefined;
    const ns: Record<string, string[]> = {};
    for (const o of state.objects) ns[o.name] = [];
    return ns;
  }, [state?.objects]);

  const newTab = useCallback((text = "", name?: string) => {
    seq += 1;
    const id = `q${seq}`;
    setTabs((ts) => [...ts, { id, name: name ?? `Query ${seq}`, text, dirty: false, setIndex: 0 }]);
    setActive(id);
    return id;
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

  const sqlToRun = (): string => {
    const v = viewRef.current;
    if (!v) return current.text;
    const sel = v.state.selection.main;
    return (sel.empty ? v.state.doc.toString() : v.state.sliceDoc(sel.from, sel.to)).trim();
  };

  const execute = useCallback(
    async (sql: string, tabId: string) => {
      if (!sessionId || !conn) return;
      setRunning(true);
      try {
        const out = await api.runQuery(sessionId, sql);
        patchTab(tabId, { output: out, setIndex: Math.max(0, out.results.findIndex((r) => r.columns.length > 0)) });
        const withRows = out.results.filter((r) => r.columns.length > 0);
        const parts = out.results.map((r) =>
          r.columns.length > 0
            ? `${r.rows.length.toLocaleString("pt-BR")} linha(s)${r.truncated ? " (limitado a 5.000)" : ""}`
            : r.rowsAffected != null
              ? `${r.rowsAffected.toLocaleString("pt-BR")} linha(s) afetada(s)`
              : "comando executado",
        );
        log(`${parts.join(" · ")} · ${out.elapsedMs} ms`, "ok");
        setResultTab(withRows.length > 0 ? "resultados" : "mensagens");
        addHistory({ connId: conn.id, sql, elapsedMs: out.elapsedMs });
      } catch (e) {
        const msg = (e as Error).message;
        log(msg, "err");
        setResultTab("mensagens");
        addHistory({ connId: conn.id, sql, error: msg });
      } finally {
        setRunning(false);
      }
    },
    [sessionId, conn, addHistory],
  );

  const run = useCallback(() => {
    const sql = sqlToRun();
    if (!sql) return;
    if (!sessionId || !conn) {
      log(state?.status === "connecting" ? "Aguarde: conectando…" : "Nenhuma conexão ativa. Escolha uma conexão no botão à direita da barra.", "err");
      setResultTab("mensagens");
      return;
    }
    if (conn.ambiente === "producao" && isWriteStatement(sql)) {
      setPending(sql);
      return;
    }
    execute(sql, current.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, conn, state?.status, current.id, execute]);

  const explain = async () => {
    const sql = sqlToRun();
    const build = conn ? EXPLAIN[conn.config.kind] : null;
    if (!sql || !sessionId || !build) return;
    setRunning(true);
    try {
      const out = await api.runQuery(sessionId, build(sql.replace(/;\s*$/, "")));
      patchTab(current.id, { plan: out });
      setResultTab("plano");
    } catch (e) {
      log((e as Error).message, "err");
      setResultTab("mensagens");
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "t") {
        e.preventDefault();
        newTab();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newTab]);

  useEffect(() => () => onCursor(undefined), [onCursor]);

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

  const out = current.output;
  const sets = out?.results.filter((r) => r.columns.length > 0) ?? [];
  const set = sets[Math.min(current.setIndex, sets.length - 1)];
  const canExplain = !!conn && !!EXPLAIN[conn.config.kind] && !!sessionId;
  const connHistory = history.filter((h) => !conn || h.connId === conn.id);

  const copy = async () => {
    if (!set) return;
    await navigator.clipboard.writeText(toTsv(set));
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <>
      <Explorer onNewConnection={onNewConnection} onOpenObject={onOpenObject} />

      <main className="editor-main">
        <div role="tablist" aria-label="Consultas abertas" className="tabs">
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
          <button className="ib" aria-label="Nova consulta" title="Nova consulta (Ctrl T)" style={{ alignSelf: "center", marginLeft: 4 }} onClick={() => newTab()}>
            <Icon name="plus" />
          </button>
        </div>

        <div className="toolbar">
          <button className="btn pri" onClick={run} disabled={running}>
            {running ? <span className="spin" style={{ borderTopColor: "#fff" }} /> : <Icon name="play" size={12} filled />}
            Executar
            <span style={{ fontSize: 11, opacity: 0.75, fontWeight: 500 }}>Ctrl ↵</span>
          </button>
          <button className="btn gh" disabled title="Cancelar consultas chega em uma próxima etapa">
            <Icon name="stop" size={14} />
            Parar
          </button>
          <div className="vsep" />
          <button className="btn gh" onClick={explain} disabled={!canExplain || running} title={conn?.config.kind === "sqlserver" ? "Plano de execução do SQL Server chega depois" : "Mostra o plano de execução"}>
            <Icon name="explain" size={14} />
            Explicar
          </button>
          <div style={{ flex: 1 }} />
          {conn?.ambiente === "producao" && (
            <span className="envtag" style={{ borderColor: "#7A1C22", color: "#FF5A64" }}>
              PRODUÇÃO
            </span>
          )}
          <ConnectionPicker onNewConnection={onNewConnection} />
        </div>

        <div className="code" style={{ height: editorHeight }}>
          <SqlEditor
            docId={current.id}
            initialDoc={current.text}
            kind={conn?.config.kind}
            schema={completion}
            viewRef={viewRef}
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
                {r.id === "resultados" && set && <span className="mono" style={{ fontSize: 11, color: "var(--text-2)", marginLeft: 6 }}>{set.rows.length}</span>}
                {r.id === "mensagens" && messages.length > 0 && <span className="mono" style={{ fontSize: 11, color: "var(--text-2)", marginLeft: 6 }}>{messages.length}</span>}
              </button>
            ))}
            <div style={{ flex: 1 }} />
            {out && resultTab === "resultados" && set && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-2)", marginRight: 8 }}>
                <Icon name="check" size={14} style={{ color: "var(--ok)" }} />
                {set.rows.length.toLocaleString("pt-BR")} linhas · {out.elapsedMs} ms
              </span>
            )}
            <button className="btn gh" style={{ height: 28 }} disabled={!set || resultTab !== "resultados"} onClick={copy} title="Copia como texto separado por tabulação (cola no Excel)">
              <Icon name={copied ? "check" : "copy"} size={14} />
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>

          {resultTab === "resultados" &&
            (set ? (
              <>
                {sets.length > 1 && (
                  <div className="setbar">
                    {sets.map((s, i) => (
                      <button key={i} className={i === current.setIndex ? "on" : ""} onClick={() => patchTab(current.id, { setIndex: i })}>
                        Resultado {i + 1} · {s.rows.length}
                      </button>
                    ))}
                  </div>
                )}
                {set.truncated && <div className="banner warn" style={{ margin: "8px 12px", padding: "6px 10px" }}>Mostrando as primeiras 5.000 linhas. Use LIMIT/WHERE para refinar.</div>}
                <ResultGrid key={`${current.id}-${current.setIndex}-${out?.elapsedMs}`} set={set} />
              </>
            ) : (
              <div className="results-empty">
                <Icon name="grid" size={16} />
                {out ? "A consulta não retornou linhas. Veja a aba Mensagens." : "Execute uma consulta para ver os resultados aqui."}
              </div>
            ))}

          {resultTab === "mensagens" &&
            (messages.length ? (
              <div className="mono" style={{ flex: 1, overflow: "auto", padding: "10px 14px", fontSize: 12, lineHeight: "20px", userSelect: "text" }}>
                {messages.map((m, i) => (
                  <div key={i} style={{ color: m.level === "err" ? "#FF8A8A" : m.level === "ok" ? "#4ADE80" : "var(--text-3)", whiteSpace: "pre-wrap", opacity: i === 0 ? 1 : 0.7 }}>
                    [{new Date(m.at).toLocaleTimeString("pt-BR")}] {m.text}
                  </div>
                ))}
              </div>
            ) : (
              <div className="results-empty">Nenhuma mensagem ainda.</div>
            ))}

          {resultTab === "plano" &&
            (current.plan?.results[0]?.columns.length ? (
              <ResultGrid set={current.plan.results[0]} />
            ) : (
              <div className="results-empty">
                <Icon name="explain" size={16} />
                {canExplain ? "Clique em Explicar para ver o plano de execução da consulta." : "Conecte-se a PostgreSQL, MySQL ou SQLite para ver o plano."}
              </div>
            ))}

          {resultTab === "historico" &&
            (connHistory.length ? (
              <ul className="hist">
                {connHistory.map((h) => (
                  <li key={h.id} title="Abrir em nova aba" onClick={() => newTab(h.sql)}>
                    <Icon name="history" size={14} style={{ color: "var(--text-2)" }} />
                    <code>{h.sql.replace(/\s+/g, " ")}</code>
                    <span className="mono" style={{ color: h.error ? "#FF6B6B" : "var(--text-2)", fontSize: 11.5 }}>{h.error ? "erro" : `${h.elapsedMs} ms`}</span>
                    <span style={{ color: "var(--text-2)", width: 64, textAlign: "right" }}>{new Date(h.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="results-empty">
                <Icon name="history" size={16} />
                As consultas executadas nesta sessão aparecem aqui.
              </div>
            ))}
        </section>
      </main>

      {pending && conn && (
        <Confirm
          title="Alterar dados em produção?"
          confirmLabel="Executar mesmo assim"
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const sql = pending;
            setPending(null);
            execute(sql, current.id);
          }}
        >
          <p style={{ margin: "0 0 10px" }}>
            Você está conectado em <b>{conn.name}</b>, marcada como produção, e o comando abaixo altera dados ou estrutura.
          </p>
          <pre className="mono" style={{ margin: 0, padding: 10, borderRadius: 7, background: "var(--bg)", border: "1px solid var(--border-soft)", maxHeight: 180, overflow: "auto", fontSize: 12, whiteSpace: "pre-wrap" }}>
            {pending}
          </pre>
        </Confirm>
      )}
    </>
  );
}
