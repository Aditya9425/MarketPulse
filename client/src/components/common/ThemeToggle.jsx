import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "../../hooks/useTheme.js";

const OPTIONS = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon }
];

export function ThemeToggle() {
  const { preference, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const activeOption = OPTIONS.find((opt) => opt.value === preference) || OPTIONS[0];
  const ActiveIcon = activeOption.icon;

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleSelect = (value) => {
    setTheme(value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="mp-theme-dropdown" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className="mp-theme-trigger"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Appearance preference: ${activeOption.label}`}
      >
        <ActiveIcon size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>{activeOption.label}</span>
        <ChevronDown
          size={14}
          strokeWidth={1.75}
          aria-hidden="true"
          className={`mp-theme-chevron${open ? " mp-theme-chevron-open" : ""}`}
        />
      </button>

      {open && (
        <div className="mp-theme-menu" role="menu" aria-label="Theme options">
          {OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = preference === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`mp-theme-option${active ? " mp-theme-option-active" : ""}`}
                onClick={() => handleSelect(opt.value)}
              >
                <span className="mp-theme-option-label">
                  <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>{opt.label}</span>
                </span>
                {active && <Check size={14} strokeWidth={2} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
