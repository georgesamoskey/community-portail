"use client";

/** Boutons, champs et interrupteurs Material des écrans de l'app Android. */

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";

export const buttonClass = (
  variant: "filled" | "outlined" | "text" | "danger" = "filled",
) =>
  cx(
    "native-pressable inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40",
    variant === "filled" && "min-h-12 bg-brand-500 px-5 text-white",
    variant === "outlined" &&
      "min-h-12 border border-[var(--outline-variant)] bg-surface px-5 text-brand-600",
    variant === "text" && "min-h-11 px-3 text-brand-600",
    variant === "danger" && "min-h-11 px-3 text-[#a32d21] dark:text-[#ff9d9a]",
  );

export function MButton({
  variant,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "filled" | "outlined" | "text" | "danger";
}) {
  return (
    <button type="button" className={cx(buttonClass(variant), className)} {...props} />
  );
}

export function MField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="block px-1 text-xs font-medium text-ink-mute">{label}</span>
      {children}
      {hint ? <span className="block px-1 text-xs text-ink-mute">{hint}</span> : null}
    </label>
  );
}

export function SwitchRow({
  title,
  subtitle,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  subtitle?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-16 w-full items-center gap-3 px-3.5 py-2.5 text-left disabled:opacity-50"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{title}</span>
        {subtitle ? <span className="block text-xs text-ink-mute">{subtitle}</span> : null}
      </span>
      <span
        aria-hidden
        className={cx(
          "relative h-8 w-[52px] shrink-0 rounded-full border-2 transition-colors",
          checked
            ? "border-brand-500 bg-brand-500"
            : "border-[var(--outline-variant)] bg-[var(--surface-variant)]",
        )}
      >
        <span
          className={cx(
            "absolute top-1/2 -translate-y-1/2 rounded-full transition-all",
            checked ? "left-[22px] h-6 w-6 bg-white" : "left-1.5 h-4 w-4 bg-ink-mute",
          )}
        />
      </span>
    </button>
  );
}
