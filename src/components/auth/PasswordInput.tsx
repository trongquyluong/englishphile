"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

type PasswordInputProps = {
  id: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  required?: boolean;
  placeholder?: string;
  value?: string;
  onChange?: (value: string) => void;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  disabled?: boolean;
};

export function PasswordInput({
  id,
  name,
  autoComplete,
  required = true,
  placeholder,
  value,
  onChange,
  ariaInvalid,
  ariaDescribedBy,
  disabled = false,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative flex items-center">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
        disabled={disabled}
        {...(value !== undefined ? { value } : {})}
        {...(onChange ? { onChange: (event) => onChange(event.target.value) } : {})}
        aria-invalid={ariaInvalid ? "true" : undefined}
        aria-describedby={ariaDescribedBy}
        className="field min-h-11 w-full pr-12"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        disabled={disabled}
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        aria-pressed={visible}
        className="absolute right-1 inline-flex size-10 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-panel-muted hover:text-foreground disabled:opacity-50"
      >
        {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
      </button>
    </div>
  );
}
