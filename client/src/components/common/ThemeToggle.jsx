import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "../../hooks/useTheme.js";

const OPTIONS = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon }
];

export function ThemeToggle() {
  const { preference, setTheme } = useTheme();

  return (
    <div className="mp-theme-group" role="group" aria-label="Appearance preference">
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = preference === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            className={`mp-theme-btn${active ? " mp-theme-btn-active" : ""}`}
            onClick={() => setTheme(opt.value)}
            aria-label={`Use ${opt.label.toLowerCase()} theme`}
            aria-pressed={active}
          >
            <Icon size={14} aria-hidden="true" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
