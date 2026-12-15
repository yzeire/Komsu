"use client";

import { useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";

export interface PasswordInputProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  onBlur?: () => void;
  autoComplete?: "current-password" | "new-password";
  placeholder?: string;
  error?: string;
  showStrengthRules?: boolean;
  disabled?: boolean;
}

export function PasswordInput({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  autoComplete = "current-password",
  placeholder = "En az 8 karakter",
  error,
  showStrengthRules = false,
  disabled = false,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;
  const rulesId = `${id}-rules`;

  const hasMinLength = value.length >= 8;
  const hasLetter = /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(value);
  const hasDigit = /\d/.test(value);

  const describedBy = [
    error ? errorId : null,
    showStrengthRules ? rulesId : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 pr-12 text-sm text-foreground transition-colors duration-150 placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:opacity-60 ${
            error ? "border-status-danger-fg" : "border-border"
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          disabled={disabled}
          aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
          aria-pressed={visible}
          className="absolute right-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-status-danger-fg"
        >
          {error}
        </p>
      ) : null}

      {showStrengthRules ? (
        <ul
          id={rulesId}
          aria-label="Şifre güvenlik kuralları"
          className="grid grid-cols-1 gap-1 pt-1 text-xs sm:grid-cols-3"
        >
          {[
            { ok: hasMinLength, label: "8+ karakter" },
            { ok: hasLetter, label: "En az 1 harf" },
            { ok: hasDigit, label: "En az 1 rakam" },
          ].map((rule) => (
            <li
              key={rule.label}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium ${
                rule.ok
                  ? "bg-status-success-bg text-status-success-fg"
                  : "bg-surface-muted text-muted-foreground"
              }`}
            >
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{rule.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
