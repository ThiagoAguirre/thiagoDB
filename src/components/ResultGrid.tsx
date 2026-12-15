import { useState } from "react";
import type { ResultSet } from "../api";

const NUM = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i;

/** Grade somente leitura de um conjunto de resultados. */
export function ResultGrid({ set, offset = 0 }: { set: ResultSet; offset?: number }) {
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const numericCols = set.columns.map((_, c) => {
    let seen = 0;
    for (const r of set.rows) {
      const v = r[c];
      if (v == null) continue;
      if (!NUM.test(v)) return false;
      if (++seen > 20) break;
    }
    return seen > 0;
  });

  return (
    <div className="gridwrap">
      <table className="tb">
        <thead>
          <tr>
            <th className="rn">#</th>
            {set.columns.map((c, i) => (
              <th key={i} style={numericCols[i] ? { textAlign: "right" } : undefined}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {set.rows.map((row, r) => (
            <tr key={r} className={focus?.[0] === r ? "focusrow" : undefined}>
              <td className="rn">{offset + r + 1}</td>
              {row.map((v, c) => {
                const cls = [v == null ? "null" : numericCols[c] ? "num" : "", focus?.[0] === r && focus[1] === c ? "focus" : ""].join(" ").trim();
                return (
                  <td key={c} className={cls || undefined} title={v != null && v.length > 60 ? v : undefined} onClick={() => setFocus([r, c])}>
                    {v ?? "NULL"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Conjunto como texto separado por tabulação (cola direto em planilhas). */
export function toTsv(set: ResultSet): string {
  const esc = (v: string | null) => (v == null ? "" : /[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [set.columns.map(esc).join("\t"), ...set.rows.map((r) => r.map(esc).join("\t"))].join("\n");
}
