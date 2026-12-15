import { Fragment } from "react";
import { Icon } from "./Icon";
import { NAV_GROUPS, SETTINGS_ITEM, type NavItem, type ViewId } from "../nav";

export function NavRail({ active, onSelect }: { active: ViewId; onSelect: (id: ViewId) => void }) {
  const btn = (item: NavItem) => (
    <button
      key={item.id}
      className={`rb${active === item.id ? " on" : ""}`}
      aria-label={item.label}
      title={item.label}
      aria-current={active === item.id ? "page" : undefined}
      onClick={() => onSelect(item.id)}
    >
      <Icon name={item.icon} />
    </button>
  );

  return (
    <nav className="rail" aria-label="Navegação principal">
      {NAV_GROUPS.map((group, i) => (
        <Fragment key={i}>
          {i > 0 && <div className="sep" />}
          {group.map(btn)}
        </Fragment>
      ))}
      <div style={{ flex: 1 }} />
      {btn(SETTINGS_ITEM)}
      <div className="avatar">TH</div>
    </nav>
  );
}
