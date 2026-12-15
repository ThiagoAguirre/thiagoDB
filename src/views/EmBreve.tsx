import { Icon } from "../components/Icon";
import type { NavItem } from "../nav";

/** Tela reservada para uma função que chega em um passo futuro do plano. */
export function EmBreve({ item }: { item: NavItem }) {
  return (
    <main className="soon">
      <div className="soon-card">
        <span className="ti">
          <Icon name={item.icon} size={22} />
        </span>
        <h2>{item.label}</h2>
        <p>Esta tela já está no lugar certo da navegação e ganha funcionalidade em uma próxima etapa.</p>
        {item.step && <span className="tag">{item.step.toUpperCase()}</span>}
      </div>
    </main>
  );
}
