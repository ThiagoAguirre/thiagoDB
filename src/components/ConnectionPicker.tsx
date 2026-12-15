import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { DbBadge } from "../db";
import { useActive, useStore } from "../store";

/** Botão da barra do editor que mostra e troca a conexão ativa. */
export function ConnectionPicker({ onNewConnection }: { onNewConnection: () => void }) {
  const { saved, live, connect, setActive } = useStore();
  const { conn, state } = useActive();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button className="btn" style={{ gap: 10 }} onClick={() => setOpen((o) => !o)}>
        {conn ? <DbBadge kind={conn.config.kind} /> : <span className="dot off" />}
        {conn ? `${conn.name}${conn.config.database ? " / " + conn.config.database : ""}` : "Selecionar conexão"}
        {state?.status === "connecting" && <span className="spin" />}
        <Icon name="chevronDown" size={14} style={{ color: "var(--text-2)" }} />
      </button>
      {open && (
        <div className="menu" role="menu">
          {saved.map((c) => {
            const st = live[c.id];
            return (
              <button
                key={c.id}
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  if (st?.status === "connected") setActive(c.id);
                  else connect(c.id);
                }}
              >
                <DbBadge kind={c.config.kind} />
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                {st?.status === "connected" && <span className="dot" style={{ background: "var(--ok)" }} />}
                {c.id === conn?.id && <Icon name="check" size={14} />}
              </button>
            );
          })}
          {saved.length > 0 && <hr />}
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNewConnection();
            }}
          >
            <Icon name="plus" size={14} />
            Nova conexão
          </button>
        </div>
      )}
    </div>
  );
}
