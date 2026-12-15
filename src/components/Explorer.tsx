import { useMemo, useState } from "react";
import { Icon } from "./Icon";
import { DbBadge } from "../db";
import type { DbObject } from "../api";
import { useStore } from "../store";
import type { SavedConnection } from "../connections";

export function formatCount(n: number | null | undefined): string {
  if (n == null || n < 0) return "";
  if (n < 1000) return String(n);
  if (n < 1_000_000) return (n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: n < 10_000 ? 1 : 0 }) + "k";
  return (n / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "M";
}

interface Props {
  onNewConnection: () => void;
  /** Clique simples num objeto. */
  onSelectObject?: (connId: string, obj: DbObject) => void;
  /** Duplo clique num objeto. */
  onOpenObject?: (connId: string, obj: DbObject) => void;
}

export function Explorer({ onNewConnection, onSelectObject, onOpenObject }: Props) {
  const { saved, live, activeId, selected, connect, disconnect, setActive, refreshObjects, select } = useStore();
  const [filter, setFilter] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState(true);

  const toggle = (key: string) => setCollapsed((c) => ({ ...c, [key]: !c[key] }));

  const onConnClick = (c: SavedConnection) => {
    const st = live[c.id];
    if (!st || st.status === "error") {
      setCollapsed((x) => ({ ...x, [c.id]: false }));
      connect(c.id);
    } else {
      setActive(c.id);
      toggle(c.id);
    }
  };

  if (!open) {
    return (
      <aside className="explorer" style={{ flex: "0 0 40px", alignItems: "center", paddingTop: 6 }} aria-label="Explorer recolhido">
        <button className="ib" aria-label="Mostrar explorer" onClick={() => setOpen(true)}>
          <Icon name="collapse" size={14} style={{ transform: "scaleX(-1)" }} />
        </button>
      </aside>
    );
  }

  return (
    <aside className="explorer" aria-label="Explorer">
      <div className="panel-head">
        <span className="lbl">Explorer</span>
        <div style={{ display: "flex", gap: 2 }}>
          <button className="ib" aria-label="Nova conexão" title="Nova conexão" style={{ width: 28, height: 28 }} onClick={onNewConnection}>
            <Icon name="plus" size={14} />
          </button>
          <button
            className="ib"
            aria-label="Atualizar"
            title="Atualizar objetos"
            style={{ width: 28, height: 28 }}
            onClick={() => activeId && refreshObjects(activeId)}
          >
            <Icon name="refresh" size={14} />
          </button>
          <button className="ib" aria-label="Recolher painel" style={{ width: 28, height: 28 }} onClick={() => setOpen(false)}>
            <Icon name="collapse" size={14} />
          </button>
        </div>
      </div>
      <div style={{ padding: "10px 10px 6px" }}>
        <label className="filter">
          <Icon name="search" size={14} />
          <input aria-label="Filtrar objetos" placeholder="Filtrar objetos" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </label>
      </div>

      {saved.length === 0 ? (
        <div className="explorer-empty">
          <Icon name="database" size={28} style={{ strokeWidth: 1.25 }} />
          <span>Nenhuma conexão salva. Bancos, schemas e tabelas aparecem aqui quando você se conectar.</span>
          <button className="btn pri" style={{ height: 30 }} onClick={onNewConnection}>
            <Icon name="plus" size={14} />
            Nova conexão
          </button>
        </div>
      ) : (
        <div className="tree" role="tree">
          {saved.map((c, i) => {
            const st = live[c.id];
            const expanded = st?.status === "connected" && !collapsed[c.id];
            return (
              <div key={c.id}>
                {i > 0 && <div style={{ height: 1, background: "var(--border-soft)", margin: "6px 6px" }} />}
                <div
                  className="tr"
                  role="treeitem"
                  aria-expanded={expanded}
                  style={{ color: "var(--text)", fontWeight: c.id === activeId ? 500 : 400 }}
                  onClick={() => onConnClick(c)}
                  title={st?.info ? `${c.name} · ${st.info.version}` : c.name}
                >
                  {st?.status === "connecting" ? (
                    <span className="spin" />
                  ) : (
                    <Icon name={expanded ? "chevronDown" : "chevronRight"} size={12} style={{ color: "var(--text-2)" }} />
                  )}
                  <DbBadge kind={c.config.kind} />
                  <span className="nm">{c.name}</span>
                  {st?.status === "connected" && (
                    <span className="act">
                      <button
                        className="ib"
                        aria-label="Desconectar"
                        title="Desconectar"
                        style={{ width: 22, height: 22 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          disconnect(c.id);
                        }}
                      >
                        <Icon name="power" size={12} />
                      </button>
                    </span>
                  )}
                  {st?.status === "connected" && <span className="dot" style={{ background: "var(--ok)", marginLeft: "auto", width: 6, height: 6 }} />}
                </div>
                {st?.status === "error" && <div className="tr-err">{st.error}</div>}
                {expanded && <ObjectTree connId={c.id} objects={st.objects} error={st.objectsError} filter={filter} collapsed={collapsed} toggle={toggle} selectedKey={selected?.connId === c.id ? key(selected.object) : null} onSelect={(o) => { select({ connId: c.id, object: o }); onSelectObject?.(c.id, o); }} onOpen={(o) => onOpenObject?.(c.id, o)} />}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}

const key = (o: DbObject) => `${o.schema}.${o.name}`;

function ObjectTree(props: {
  connId: string;
  objects?: DbObject[];
  error?: string;
  filter: string;
  collapsed: Record<string, boolean>;
  toggle: (k: string) => void;
  selectedKey: string | null;
  onSelect: (o: DbObject) => void;
  onOpen: (o: DbObject) => void;
}) {
  const { connId, objects, error, filter, collapsed, toggle, selectedKey, onSelect, onOpen } = props;

  const bySchema = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const m = new Map<string, { tables: DbObject[]; views: DbObject[] }>();
    for (const o of objects ?? []) {
      if (f && !o.name.toLowerCase().includes(f)) continue;
      const g = m.get(o.schema) ?? { tables: [], views: [] };
      (o.kind === "view" ? g.views : g.tables).push(o);
      m.set(o.schema, g);
    }
    return m;
  }, [objects, filter]);

  if (error) return <div className="tr-err">{error}</div>;
  if (!objects) {
    return (
      <div className="tr" style={{ paddingLeft: 28, color: "var(--text-2)" }}>
        <span className="spin" /> Carregando objetos…
      </div>
    );
  }
  if (bySchema.size === 0) {
    return <div className="tr" style={{ paddingLeft: 28, color: "var(--text-2)", cursor: "default" }}>{filter ? "Nada encontrado" : "Nenhuma tabela"}</div>;
  }

  const single = bySchema.size === 1;
  return (
    <>
      {[...bySchema.entries()].map(([schema, g]) => {
        const sk = `${connId}/${schema}`;
        const schemaOpen = !collapsed[sk];
        const base = single ? 22 : 36;
        return (
          <div key={schema}>
            {!single && (
              <div className="tr" style={{ paddingLeft: 22 }} onClick={() => toggle(sk)}>
                <Icon name={schemaOpen ? "chevronDown" : "chevronRight"} size={12} style={{ color: "var(--text-2)" }} />
                <Icon name="folder" size={14} style={{ color: "var(--text-2)" }} />
                <span className="nm">{schema}</span>
              </div>
            )}
            {(single || schemaOpen) &&
              (["tables", "views"] as const).map((kind) => {
                const list = g[kind];
                if (list.length === 0) return null;
                const gk = `${sk}/${kind}`;
                const gOpen = !collapsed[gk];
                return (
                  <div key={kind}>
                    <div className="tr" style={{ paddingLeft: base }} onClick={() => toggle(gk)}>
                      <Icon name={gOpen ? "chevronDown" : "chevronRight"} size={12} style={{ color: "var(--text-2)" }} />
                      <Icon name="folder" size={14} style={{ color: "var(--text-2)" }} />
                      <span className="nm">{kind === "tables" ? "Tabelas" : "Views"}</span>
                      <span className="cnt">{list.length}</span>
                    </div>
                    {gOpen &&
                      list.map((o) => {
                        const sel = selectedKey === key(o);
                        return (
                          <div
                            key={o.name}
                            className={`tr${sel ? " sel" : ""}`}
                            style={{ paddingLeft: base + 18 }}
                            title={`${o.schema}.${o.name} (duplo clique abre os dados)`}
                            onClick={() => onSelect(o)}
                            onDoubleClick={() => onOpen(o)}
                          >
                            <Icon name={o.kind === "view" ? "eyeView" : "table"} size={14} style={{ color: sel ? "#FF3945" : "#60A5FA" }} />
                            <span className="nm">{o.name}</span>
                            <span className="cnt">{formatCount(o.rows)}</span>
                          </div>
                        );
                      })}
                  </div>
                );
              })}
          </div>
        );
      })}
    </>
  );
}
