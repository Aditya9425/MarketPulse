import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "../../../hooks/useTheme.js";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor }
];

export function MarketingThemeToggle() {
  const { preference, theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);

  const activeOption = OPTIONS.find((opt) => opt.value === preference) || OPTIONS[2];
  const TriggerIcon = preference === "system" ? Monitor : theme === "dark" ? Moon : Sun;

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

  useEffect(() => {
    if (!open) return;
    const activeIdx = Math.max(
      0,
      OPTIONS.findIndex((opt) => opt.value === preference)
    );
    optionRefs.current[activeIdx]?.focus();
  }, [open, preference]);

  const handleSelect = (value) => {
    setTheme(value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleOptionKeyDown = (event, idx) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      optionRefs.current[(idx + 1) % OPTIONS.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      optionRefs.current[(idx - 1 + OPTIONS.length) % OPTIONS.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      optionRefs.current[OPTIONS.length - 1]?.focus();
    }
  };

  return (
    <div className="mp-mkt-theme" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className="mp-mkt-theme-trigger"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Appearance preference: ${activeOption.label}`}
        title={`Theme: ${activeOption.label}`}
      >
        <TriggerIcon size={16} strokeWidth={1.85} aria-hidden="true" />
        <ChevronDown
          size={13}
          strokeWidth={1.9}
          aria-hidden="true"
          className={`mp-mkt-nav-chevron${open ? " is-open" : ""}`}
        />
      </button>

      {open && (
        <div className="mp-mkt-theme-menu" role="menu" aria-label="Theme options">
          {OPTIONS.map((opt, idx) => {
            const Icon = opt.icon;
            const active = preference === opt.value;
            return (
              <button
                key={opt.value}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`mp-mkt-theme-option${active ? " is-active" : ""}`}
                onClick={() => handleSelect(opt.value)}
                onKeyDown={(event) => handleOptionKeyDown(event, idx)}
              >
                <span className="mp-mkt-theme-option-left">
                  <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
                  <span>{opt.label}</span>
                </span>
                {active && <Check size={14} strokeWidth={2.2} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
