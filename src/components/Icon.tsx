import type { CSSProperties, ReactNode } from "react";

/** Ícones de traço do design DBHub (viewBox 24x24). */
const paths = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  plug: <path d="M12 22v-5M9 8V2M15 8V2M18 8v5a6 6 0 0 1-12 0V8z" />,
  terminal: <path d="m4 17 6-6-6-6M12 19h8" />,
  grid: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18" /></>),
  structure: <path d="M21 12h-8M21 6H8M21 18h-8M3 6v4a2 2 0 0 0 2 2h3M3 10v6a2 2 0 0 0 2 2h3" />,
  diagram: (<><rect x="16" y="16" width="6" height="6" rx="1" /><rect x="2" y="16" width="6" height="6" rx="1" /><rect x="9" y="2" width="6" height="6" rx="1" /><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3M12 12V8" /></>),
  box: (<><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></>),
  transfer: <path d="m21 16-4 4-4-4M17 20V4M3 8l4-4 4 4M7 4v16" />,
  archive: (<><rect x="2" y="3" width="20" height="5" rx="1" /><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4" /></>),
  pulse: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  sliders: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  search: (<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>),
  refresh: <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />,
  collapse: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18M16 9l-3 3 3 3" /></>),
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  minus: <path d="M5 12h14" />,
  square: <rect x="5" y="5" width="14" height="14" rx="1.5" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="1.5" />,
  play: <path d="m6 3 14 9-14 9z" />,
  format: <path d="M21 6H3M17 12H7M19 18H5" />,
  explain: <path d="M3 3v18h18M7 15l4-4 3 3 5-6" />,
  copy: (<><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M4 16V5a2 2 0 0 1 2-2h11" /></>),
  download: <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronRight: <path d="m9 18 6-6-6-6" />,
  link: <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />,
  file: (<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></>),
  database: (<><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export function Icon({ name, size, style, filled }: { name: IconName; size?: number; style?: CSSProperties; filled?: boolean }) {
  const s: CSSProperties = { ...(size ? { width: size, height: size } : {}), ...(filled ? { fill: "currentColor", stroke: "none" } : {}), ...style };
  return (
    <svg className="ic" viewBox="0 0 24 24" style={s} aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

/** Marca DBHub: hexágono-hub com núcleo vermelho. */
export function Logo({ size = 20, detailed = false }: { size?: number; detailed?: boolean }) {
  const w = detailed ? 1.6 : 2.4;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 2.5 27.7 9.25v13.5L16 29.5 4.3 22.75V9.25z" fill="#101622" stroke="#3B82F6" strokeWidth={w} strokeLinejoin="round" />
      <path d="M16 16V8.5M16 16l6.5 3.75M16 16l-6.5 3.75" stroke="#F8FAFC" strokeWidth={w} strokeLinecap="round" />
      {detailed && (
        <>
          <circle cx="16" cy="8.5" r="1.6" fill="#F8FAFC" />
          <circle cx="22.5" cy="19.75" r="1.6" fill="#F8FAFC" />
          <circle cx="9.5" cy="19.75" r="1.6" fill="#F8FAFC" />
        </>
      )}
      <circle cx="16" cy="16" r={detailed ? 4 : 4.2} fill="#E62429" />
    </svg>
  );
}
