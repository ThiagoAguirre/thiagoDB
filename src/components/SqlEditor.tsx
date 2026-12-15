import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { Compartment, EditorState, Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { sql, MSSQL, MySQL, PostgreSQL, SQLite, StandardSQL, type SQLNamespace } from "@codemirror/lang-sql";
import type { DbKind } from "../db";
import { tags as t } from "@lezer/highlight";

/** Cores de sintaxe do design: palavra-chave vermelha, função azul, texto âmbar, número verde. */
const dbhubHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: "#FF5A64" },
  { tag: [t.function(t.variableName), t.standard(t.name), t.typeName], color: "#60A5FA" },
  { tag: [t.string, t.special(t.string)], color: "#F59E0B" },
  { tag: [t.number, t.bool, t.null], color: "#4ADE80" },
  { tag: [t.lineComment, t.blockComment, t.comment], color: "#8391A7", fontStyle: "italic" },
  { tag: [t.operator, t.punctuation, t.paren, t.bracket], color: "#94A3B8" },
]);

const dbhubTheme = EditorView.theme(
  {
    "&": { color: "#E2E8F0", backgroundColor: "#0C111B", fontSize: "13px", height: "100%" },
    ".cm-scroller": { fontFamily: "'JetBrains Mono', ui-monospace, monospace", lineHeight: "22px" },
    ".cm-content": { caretColor: "#FF3945", paddingTop: "10px" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#FF3945", borderLeftWidth: "2px" },
    ".cm-gutters": { backgroundColor: "#0C111B", color: "#4B5A72", border: "none", paddingLeft: "8px" },
    ".cm-lineNumbers .cm-gutterElement": { minWidth: "32px", paddingRight: "12px" },
    ".cm-activeLine": { backgroundColor: "#121A29" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: "#94A3B8" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "#1E2A44 !important" },
    ".cm-matchingBracket": { backgroundColor: "#1E2A44", outline: "none" },
    ".cm-tooltip": { border: "1px solid #263246", backgroundColor: "#151D2B", borderRadius: "8px", boxShadow: "0 12px 32px rgba(0,0,0,.45)" },
    ".cm-tooltip-autocomplete > ul > li": { padding: "4px 8px", fontFamily: "'IBM Plex Sans', system-ui, sans-serif", fontSize: "12.5px" },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "#1E2A44", color: "#F8FAFC" },
    ".cm-foldGutter": { width: "12px" },
  },
  { dark: true },
);

export interface CursorPos {
  line: number;
  col: number;
}

const DIALECTS = { postgres: PostgreSQL, mysql: MySQL, sqlserver: MSSQL, sqlite: SQLite, redis: StandardSQL };

/** Mapa tabela → colunas usado no autocompletar. */
export type CompletionSchema = SQLNamespace;

interface Props {
  /** Dialeto do banco conectado (destaque e palavras-chave). */
  kind?: DbKind;
  /** Tabelas do banco conectado, para o autocompletar. */
  schema?: CompletionSchema;
  /** Recebe a instância do editor (para ler seleção e texto). */
  viewRef?: React.MutableRefObject<EditorView | null>;
  /** Identifica o documento; ao mudar, o editor troca de estado preservando o anterior. */
  docId: string;
  initialDoc: string;
  onChange: (docId: string, text: string) => void;
  onCursor: (pos: CursorPos) => void;
  onRun: () => void;
}

export function SqlEditor({ docId, initialDoc, onChange, onCursor, onRun, kind, schema, viewRef }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const states = useRef(new Map<string, EditorState>());
  const cb = useRef({ onChange, onCursor, onRun });
  cb.current = { onChange, onCursor, onRun };

  const lang = useRef(new Compartment());
  const langExt = () => sql({ dialect: DIALECTS[kind ?? "postgres"], upperCaseKeywords: true, schema });

  const extensions = (id: string): Extension[] => [
    basicSetup,
    lang.current.of(langExt()),
    syntaxHighlighting(dbhubHighlight),
    dbhubTheme,
    Prec.highest(keymap.of([{ key: "Mod-Enter", preventDefault: true, run: () => (cb.current.onRun(), true) }])),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) cb.current.onChange(id, u.state.doc.toString());
      if (u.docChanged || u.selectionSet) {
        const head = u.state.selection.main.head;
        const line = u.state.doc.lineAt(head);
        cb.current.onCursor({ line: line.number, col: head - line.from + 1 });
      }
    }),
  ];

  const stateFor = (id: string, doc: string) =>
    states.current.get(id) ?? EditorState.create({ doc, extensions: extensions(id) });

  useEffect(() => {
    if (!host.current) return;
    view.current = new EditorView({ state: stateFor(docId, initialDoc), parent: host.current });
    if (viewRef) viewRef.current = view.current;
    return () => {
      view.current?.destroy();
      view.current = null;
      if (viewRef) viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useRef(docId);
  useEffect(() => {
    const v = view.current;
    if (!v || shown.current === docId) return;
    states.current.set(shown.current, v.state);
    v.setState(stateFor(docId, initialDoc));
    v.dispatch({ effects: lang.current.reconfigure(langExt()) });
    shown.current = docId;
    v.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  // Troca dialeto/autocompletar quando a conexão muda.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch({ effects: lang.current.reconfigure(langExt()) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, schema]);

  return <div ref={host} style={{ height: "100%" }} />;
}
