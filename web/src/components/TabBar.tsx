import { NavIcon } from "./NavIcon";

export type TabId = "today" | "browse" | "profile";

const TABS: { id: TabId; label: string; icon: "today" | "search" | "profile" }[] = [
  { id: "today", label: "Today", icon: "today" },
  { id: "browse", label: "Browse", icon: "search" },
  { id: "profile", label: "Profile", icon: "profile" },
];

/** The bottom tab bar: the three top-level screens, always one tap away. */
export function TabBar({ active, onSelect }: { active: TabId; onSelect: (t: TabId) => void }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={`tabbar-item${active === t.id ? " active" : ""}`}
          aria-current={active === t.id ? "page" : undefined}
          onClick={() => onSelect(t.id)}
        >
          <NavIcon kind={t.icon} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
