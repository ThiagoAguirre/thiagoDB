import { useEffect, useRef } from "react";
import { Icon } from "./Icon";

export function Confirm({ title, children, confirmLabel, onConfirm, onCancel }: { title: string; children: React.ReactNode; confirmLabel: string; onConfirm: () => void; onCancel: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => cancelRef.current?.focus(), []);
  return (
    <div className="overlay" onMouseDown={onCancel} onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <section className="modal" role="alertdialog" aria-modal="true" style={{ width: 480 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span style={{ color: "#FBBF24", marginTop: 2 }}>
            <Icon name="alert" size={18} />
          </span>
          <div style={{ flex: 1 }}>
            <h2>{title}</h2>
          </div>
        </div>
        <div className="modal-body" style={{ color: "var(--text-3)", fontSize: 13, lineHeight: 1.55 }}>{children}</div>
        <div className="modal-foot">
          <div style={{ flex: 1 }} />
          <button ref={cancelRef} className="btn" onClick={onCancel}>Cancelar</button>
          <button className="btn pri" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}
