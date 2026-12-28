import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder = "",
  required = false,
  error = ""
}) {
  const [visible, setVisible] = useState(false);
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="mp-field">
      <label htmlFor={id} className="mp-label">
        {label}
      </label>
      <div className="mp-password-wrap">
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className="mp-input mp-input-with-toggle"
          value={value}
          onChange={onChange}
          required={required}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={errorId}
        />
        <button
          type="button"
          className="mp-password-toggle"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={visible}
        >
          {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </div>
      {error && (
        <span id={errorId} className="mp-field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
