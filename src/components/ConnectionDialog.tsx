import { useMemo, useState } from "react";
import { open as openFile } from "@tauri-apps/plugin-dialog";
import { Icon } from "./Icon";
import { DbBadge, DB_KINDS, type DbKind } from "../db";
import { api, type ConnConfig, type ServerInfo } from "../api";
import { AMBIENTES, DEFAULT_PORT, describeTarget, emptyConfig, newId, parseConnString, suggestName, type Ambiente, type SavedConnection } from "../connections";
import { isTauri } from "../tauri";
import { useStore } from "../store";

const KIND_ORDER: DbKind[] = ["postgres", "mysql", "sqlserver", "sqlite", "redis"];

export function ConnectionDialog({ editing, preset, onClose, onConnected }: { editing?: SavedConnection; preset?: ConnConfig; onClose: () => void; onConnected?: () => void }) {
  const { upsert, connect } = useStore();
  const [mode, setMode] = useState<"rapida" | "manual">(editing || preset ? "manual" : "rapida");
  const [connStr, setConnStr] = useState("");
  const [cfg, setCfg] = useState<ConnConfig>(editing?.config ?? preset ?? emptyConfig());
  const [name, setName] = useState(editing?.name ?? "");
  const [ambiente, setAmbiente] = useState<Ambiente>(editing?.ambiente ?? "local");
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState<"test" | "save" | null>(null);
  const [result, setResult] = useState<{ ok: true; info: ServerInfo } | { ok: false; error: string } | null>(null);

  const parsed = useMemo(() => parseConnString(connStr), [connStr]);
  const effective: ConnConfig = mode === "rapida" && parsed ? parsed : cfg;
  const finalName = name.trim() || suggestName(effective);
  const valid = effective.kind === "sqlite" ? !!effective.file.trim() : !!effective.host.trim();
  const isRedis = effective.kind === "redis";

  const set = (p: Partial<ConnConfig>) => {
    setCfg((c) => ({ ...c, ...p }));
    setResult(null);
  };

  const pickKind = (kind: DbKind) => {
    set({ kind, port: DEFAULT_PORT[kind] ?? null, host: kind === "sqlite" ? "" : cfg.host || "localhost" });
  };

  const test = async () => {
    setBusy("test");
    setResult(null);
    try {
      setResult({ ok: true, info: await api.testConnection(effective) });
    } catch (e) {
      setResult({ ok: false, error: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy("save");
    const conn: SavedConnection = { id: editing?.id ?? newId(), name: finalName, ambiente, config: effective, lastUsed: editing?.lastUsed };
    upsert(conn);
    const ok = await connect(conn.id, conn);
    setBusy(null);
    if (ok) {
      onConnected?.();
      onClose();
    } else {
      setResult({ ok: false, error: "Conexão salva, mas não foi possível conectar. Veja o erro no explorer ou teste a conexão." });
    }
  };

  const chooseFile = async () => {
    const file = await openFile({ multiple: false, filters: [{ name: "SQLite", extensions: ["db", "sqlite", "sqlite3", "db3"] }] });
    if (typeof file === "string") set({ file });
  };

  return (
    <div className="overlay" onMouseDown={onClose} style={{ paddingTop: 48 }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="nc-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ flex: 1 }}>
            <h2 id="nc-title">{editing ? "Editar conexão" : "Nova conexão"}</h2>
            <p>Cole uma string de conexão ou preencha os campos manualmente.</p>
          </div>
          <button className="ib" aria-label="Fechar" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body">
          <div className="seg" role="tablist">
            <button role="tab" aria-selected={mode === "rapida"} onClick={() => setMode("rapida")}>Conexão rápida</button>
            <button
              role="tab"
              aria-selected={mode === "manual"}
              onClick={() => {
                if (mode === "rapida" && parsed) setCfg(parsed);
                setMode("manual");
              }}
            >
              Manual
            </button>
          </div>

          {mode === "rapida" ? (
            <>
              <div className="field">
                <label htmlFor="nc-conn">String de conexão</label>
                <input
                  id="nc-conn"
                  className="input mono"
                  autoFocus
                  spellCheck={false}
                  autoComplete="off"
                  value={connStr}
                  placeholder="postgresql://usuario:senha@host:5432/banco"
                  onChange={(e) => {
                    setConnStr(e.target.value);
                    setResult(null);
                  }}
                />
              </div>
              {connStr.trim() && !parsed && (
                <div className="banner warn">Não reconheci essa string. Formatos aceitos: postgresql://, mysql://, sqlserver://, Server=…;Database=… ou o caminho de um arquivo .db/.sqlite.</div>
              )}
              {parsed && (
                <div className="parsed">
                  <div>
                    <span>Banco</span>
                    <b style={{ fontFamily: "var(--font-ui)" }}>{DB_KINDS[parsed.kind].label}</b>
                  </div>
                  {parsed.kind === "sqlite" ? (
                    <div style={{ gridColumn: "span 2" }}>
                      <span>Arquivo</span>
                      <b title={parsed.file}>{parsed.file}</b>
                    </div>
                  ) : (
                    <>
                      <div>
                        <span>Host</span>
                        <b title={describeTarget(parsed)}>{parsed.host}:{parsed.port}</b>
                      </div>
                      <div>
                        <span>Banco de dados</span>
                        <b>{parsed.database || "padrão"}</b>
                      </div>
                      <div>
                        <span>Usuário</span>
                        <b>{parsed.user || "padrão"}</b>
                      </div>
                      <div>
                        <span>Senha</span>
                        <b>{parsed.password ? "••••••" : "sem senha"}</b>
                      </div>
                      <div>
                        <span>SSL</span>
                        <b>{parsed.ssl ? "sim" : "não"}</b>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="field">
                <label>Tipo</label>
                <div className="kinds">
                  {KIND_ORDER.map((k) => (
                    <button key={k} className="kind" aria-pressed={cfg.kind === k} onClick={() => pickKind(k)} title={k === "redis" ? "Redis chega no passo 3" : undefined}>
                      <DbBadge kind={k} size={24} />
                      {DB_KINDS[k].label}
                    </button>
                  ))}
                </div>
              </div>
              {cfg.kind === "sqlite" ? (
                <div className="field">
                  <label htmlFor="m-file">Arquivo</label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input id="m-file" className="input mono" value={cfg.file} placeholder="/caminho/para/banco.db" onChange={(e) => set({ file: e.target.value })} />
                    {isTauri() && (
                      <button className="btn" style={{ height: 34 }} onClick={chooseFile}>
                        Escolher…
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid2">
                    <div className="field">
                      <label htmlFor="m-host">Host</label>
                      <input id="m-host" className="input mono" value={cfg.host} onChange={(e) => set({ host: e.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor="m-porta">Porta</label>
                      <input
                        id="m-porta"
                        className="input mono"
                        inputMode="numeric"
                        value={cfg.port ?? ""}
                        onChange={(e) => set({ port: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null })}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="m-banco">Banco de dados</label>
                    <input id="m-banco" className="input mono" value={cfg.database} placeholder="opcional" onChange={(e) => set({ database: e.target.value })} />
                  </div>
                  <div className="grid2b">
                    <div className="field">
                      <label htmlFor="m-user">Usuário</label>
                      <input id="m-user" className="input mono" value={cfg.user} autoComplete="off" onChange={(e) => set({ user: e.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor="m-pass">Senha</label>
                      <div style={{ position: "relative" }}>
                        <input
                          id="m-pass"
                          className="input mono"
                          type={showPass ? "text" : "password"}
                          value={cfg.password}
                          autoComplete="off"
                          style={{ paddingRight: 36 }}
                          onChange={(e) => set({ password: e.target.value })}
                        />
                        <button
                          className="ib"
                          aria-label={showPass ? "Ocultar senha" : "Mostrar senha"}
                          style={{ position: "absolute", right: 1, top: 1, width: 32, height: 32 }}
                          onClick={() => setShowPass((v) => !v)}
                        >
                          <Icon name={showPass ? "eyeOff" : "eye"} size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                  <label className="check">
                    <input type="checkbox" checked={cfg.ssl} onChange={(e) => set({ ssl: e.target.checked })} />
                    Exigir SSL
                  </label>
                </>
              )}
            </>
          )}

          <div className="grid2b" style={{ alignItems: "end" }}>
            <div className="field">
              <label htmlFor="nc-nome">Nome da conexão</label>
              <input id="nc-nome" className="input" value={name} placeholder={suggestName(effective)} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label>Ambiente</label>
              <div className="envs">
                {(Object.keys(AMBIENTES) as Ambiente[]).map((a) => (
                  <button
                    key={a}
                    className="env"
                    aria-pressed={ambiente === a}
                    onClick={() => setAmbiente(a)}
                    style={ambiente === a ? { borderColor: AMBIENTES[a].border, color: AMBIENTES[a].color, background: "#0c111b" } : undefined}
                  >
                    {AMBIENTES[a].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {ambiente === "producao" && (
            <div className="banner warn">
              <Icon name="alert" size={14} />
              Conexões de produção pedem confirmação antes de INSERT, UPDATE, DELETE e comandos que alteram a estrutura.
            </div>
          )}
          {isRedis && <div className="banner warn">Redis chega no passo 3 do plano. Você já pode salvar a conexão, mas ainda não dá para conectar.</div>}
          {result?.ok === true && (
            <div className="banner ok">
              <Icon name="check" size={14} />
              Conexão OK · versão {result.info.version} · {result.info.latencyMs} ms
            </div>
          )}
          {result?.ok === false && (
            <div className="banner err">
              <Icon name="alert" size={14} />
              {result.error}
            </div>
          )}
        </div>
        <div className="modal-foot">
          <div style={{ flex: 1 }} />
          <button className="btn gh" onClick={onClose}>Cancelar</button>
          <button className="btn" disabled={!valid || isRedis || busy !== null} onClick={test}>
            {busy === "test" ? "Testando…" : "Testar conexão"}
          </button>
          <button
            className="btn pri"
            disabled={!valid || busy !== null}
            onClick={
              isRedis
                ? () => {
                    upsert({ id: editing?.id ?? newId(), name: finalName, ambiente, config: effective, lastUsed: editing?.lastUsed });
                    onClose();
                  }
                : save
            }
          >
            {busy === "save" ? "Conectando…" : isRedis ? "Salvar" : "Salvar e conectar"}
          </button>
        </div>
      </section>
    </div>
  );
}
