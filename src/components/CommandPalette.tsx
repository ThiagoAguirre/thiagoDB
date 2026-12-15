import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { ALL_NAV, type ViewId } from "../nav";

export function CommandPalette({ onClose, onSelect }: { onClose: () => void; onSelect: (v: ViewId) => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const items = useMemo(() => {
    const n = q.trim().toLowerCase();
    return ALL_NAV.filter((i) => !n || i.label.toLowerCase().includes(n));
  }, [q]);

  const pick = (i: number) => {
    const item = items[i];
    if (item) onSelect(item.id);
    onClose();
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-label="Paleta de comandos" onMouseDown={(e) => e.stopPropagation()}>
        <label className="filter">
          <Icon name="search" size={14} />
          <input
            ref={input}
            value={q}
            placeholder="Ir para…"
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(s + 1, items.length - 1)));
              else if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
              else if (e.key === "Enter") pick(sel);
            }}
          />
        </label>
        <ul role="listbox">
          {items.map((item, i) => (
            <li key={item.id} role="option" aria-selected={i === sel} className={i === sel ? "on" : ""} onMouseEnter={() => setSel(i)} onClick={() => pick(i)}>
              <Icon name={item.icon} size={14} />
              {item.label}
              {item.step && <small>{item.step}</small>}
            </li>
          ))}
          {items.length === 0 && <li style={{ cursor: "default" }}>Nada encontrado</li>}
        </ul>
      </div>
    </div>
  );
}
