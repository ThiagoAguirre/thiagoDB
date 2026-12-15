import type { IconName } from "./components/Icon";

export type ViewId =
  | "inicio" | "conexoes" | "editor" | "dados" | "estrutura" | "diagramas"
  | "docker" | "importar" | "backups" | "monitoramento" | "configuracoes";

export interface NavItem {
  id: ViewId;
  label: string;
  icon: IconName;
  /** Em qual passo do plano a tela ganha funcionalidade real. */
  step?: string;
}

/** Ordem e agrupamento da barra lateral, como no design. */
export const NAV_GROUPS: NavItem[][] = [
  [
    { id: "inicio", label: "Início", icon: "home" },
    { id: "conexoes", label: "Conexões", icon: "plug", step: "Passo 2" },
  ],
  [
    { id: "editor", label: "Editor SQL", icon: "terminal" },
    { id: "dados", label: "Dados", icon: "grid", step: "Passo 2" },
    { id: "estrutura", label: "Estrutura", icon: "structure", step: "Passo 2" },
    { id: "diagramas", label: "Diagramas", icon: "diagram", step: "Depois do passo 4" },
  ],
  [
    { id: "docker", label: "Docker", icon: "box", step: "Passo 3" },
    { id: "importar", label: "Importar / Exportar", icon: "transfer", step: "Passo 4" },
    { id: "backups", label: "Backups", icon: "archive", step: "Depois do passo 4" },
    { id: "monitoramento", label: "Monitoramento", icon: "pulse", step: "Depois do passo 4" },
  ],
];

export const SETTINGS_ITEM: NavItem = { id: "configuracoes", label: "Configurações", icon: "sliders", step: "Passo 4" };

export const ALL_NAV: NavItem[] = [...NAV_GROUPS.flat(), SETTINGS_ITEM];
