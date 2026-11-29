"use client";

/** `AuthScaffold` et les champs de connexion de l'app Android. */

import Link from "next/link";
import {
  forwardRef,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { cx } from "@/lib/cx";
import { useI18n } from "@/lib/i18n/context";
import type { CountryCode } from "@/lib/i18n/config";
import { countryOptions, countryFlag } from "@/lib/country-flag";
import { passwordStrength } from "@/lib/auth-form";
import { BottomSheet } from "@/components/native-ux";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { PwaInstallPrompt } from "@/components/offline-ui";

export function BrandLogo({ className = "h-14 w-14" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/logo-mark.png"
      alt=""
      width={56}
      height={56}
      className={cx("rounded-full border-2 border-white/55 object-cover shadow-lift", className)}
    />
  );
}

export function AuthScaffold({
  title,
  subtitle,
  back,
  onBack,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Lien de retour ; `onBack` pour revenir à l'étape précédente. */
  back?: string;
  onBack?: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const arrow = (
    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
    </svg>
  );
  const backClass = "inline-flex h-12 w-12 items-center justify-center rounded-full text-ink";

  return (
    <div className="auth-halo min-h-dvh">
      {/* Fixe : le formulaire qui défile s'efface sous la barre. */}
      <header className="sticky top-0 z-20 mx-auto flex max-w-md items-center justify-between bg-[linear-gradient(var(--background)_78%,transparent)] px-3 pb-3 pt-[max(0.25rem,env(safe-area-inset-top))]">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label={t("common.back")} className={backClass}>
            {arrow}
          </button>
        ) : back ? (
          <Link href={back} aria-label={t("common.back")} className={backClass}>
            {arrow}
          </Link>
        ) : (
          <span className="h-12 w-12" />
        )}
        <LocaleSwitcher compact showCountry={false} />
      </header>
      <main className="mx-auto w-full max-w-md px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">
        <BrandLogo />
        <h1 className="mt-5 text-[28px] font-bold leading-tight text-ink">{title}</h1>
        {subtitle ? <p className="mt-1.5 text-base text-ink-mute">{subtitle}</p> : null}
        <div className="mt-7">{children}</div>
      </main>
      <PwaInstallPrompt />
    </div>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  /** Message affiché quand `showError` est vrai ou que le champ a été quitté. */
  error?: string | null;
  showError?: boolean;
  hint?: ReactNode;
  ok?: boolean;
  trailing?: ReactNode;
};

export const AuthField = forwardRef<HTMLInputElement, FieldProps>(function AuthField(
  { label, error, showError, hint, ok, trailing, className, onBlur, ...input },
  ref,
) {
  const id = useId();
  const [left, setLeft] = useState(false);
  const shown = error && (showError || (left && String(input.value ?? "") !== "")) ? error : null;
  return (
    <div className="space-y-1">
      <div className="relative">
        <input
          {...input}
          ref={ref}
          id={id}
          aria-invalid={shown ? true : undefined}
          aria-describedby={shown || hint ? `${id}-help` : undefined}
          onBlur={(e) => {
            setLeft(true);
            onBlur?.(e);
          }}
          className={cx(
            "m-input peer !min-h-14 !rounded-xl",
            Boolean(trailing) && "!pr-14",
            shown && "!border-[#c0392b]",
            className,
          )}
        />
        <label
          htmlFor={id}
          className={cx(
            "pointer-events-none absolute -top-2 left-3 bg-[linear-gradient(transparent_50%,var(--surface)_50%)] px-1 text-xs leading-4",
            shown ? "text-[#a32d21] dark:text-[#ff9d9a]" : "text-ink-mute peer-focus:text-brand-600",
          )}
        >
          {label}
        </label>
        {trailing ? <span className="absolute right-1 top-1/2 -translate-y-1/2">{trailing}</span> : null}
      </div>
      {shown || hint ? (
        <p
          id={`${id}-help`}
          role={shown ? "alert" : undefined}
          className={cx(
            "px-3 text-xs",
            shown
              ? "text-[#a32d21] dark:text-[#ff9d9a]"
              : ok
                ? "text-[#1c7a43] dark:text-[#6fd99b]"
                : "text-ink-mute",
          )}
        >
          {shown ?? hint}
        </p>
      ) : null}
    </div>
  );
});

export const PasswordField = forwardRef<HTMLInputElement, Omit<FieldProps, "type" | "trailing">>(
  function PasswordField(props, ref) {
    const { t } = useI18n();
    const [visible, setVisible] = useState(false);
    return (
      <AuthField
        {...props}
        ref={ref}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        trailing={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={t(visible ? "m.reauth_hide_password" : "m.reauth_show_password")}
            aria-pressed={visible}
            className="inline-flex h-12 w-12 items-center justify-center text-ink-mute"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path
                d={
                  visible
                    ? "M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92A11.8 11.8 0 0 0 23 12c-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.74 2.74A11.8 11.8 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l3.35 3.35L21 20.74 3.27 3 2 4.27zM12 17a5 5 0 0 1-4.46-7.25l1.57 1.57c-.07.22-.11.45-.11.68a3 3 0 0 0 3 3c.23 0 .46-.04.68-.11l1.57 1.57c-.68.34-1.44.54-2.25.54z"
                    : "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"
                }
              />
            </svg>
          </button>
        }
      />
    );
  },
);

const STRENGTH = [
  ["weak", "bg-[#c0392b]"],
  ["fair", "bg-[#d4a017]"],
  ["good", "bg-[#0e9aa7]"],
  ["strong", "bg-[#27ae60]"],
] as const;

export function PasswordStrength({ password }: { password: string }) {
  const { t } = useI18n();
  if (!password) return null;
  const level = passwordStrength(password);
  const [key, color] = STRENGTH[level - 1]!;
  return (
    <div className="space-y-1 px-1">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cx("h-1 flex-1 rounded-full", i <= level ? color : "bg-[var(--outline-variant)]")} />
        ))}
      </div>
      <p role="status" className="text-[11px] text-ink-mute">
        {t("m.parity_g_strength_label", { a: t(`m.parity_g_strength_${key}`) })}
      </p>
    </div>
  );
}

export function CountryField({
  value,
  onChange,
  disabled,
}: {
  value: CountryCode;
  onChange: (code: CountryCode) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const options = countryOptions();
  const current = options.find((o) => o.code === value);
  const needle = query.trim().toLowerCase();
  const found = options.filter(
    (o) => !needle || `${o.name} ${o.code} ${o.dial}`.toLowerCase().includes(needle),
  );
  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={t("m.parity_g_country_cd", { a: current?.name ?? value, b: current?.dial ?? "" })}
        className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-[var(--outline-variant)] bg-surface px-4 py-2 text-left disabled:opacity-60"
      >
        <span className="text-2xl" aria-hidden>{countryFlag(value)}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-ink-mute">{t("m.login_country_label")}</span>
          <span className="block truncate text-base text-ink">{`${current?.name ?? value} (${current?.dial ?? ""})`}</span>
        </span>
        <span aria-hidden className="text-ink-mute">▾</span>
      </button>
      <BottomSheet allScreens open={open} onClose={close} title={t("m.login_pick_country")}>
        <div className="space-y-2 overflow-y-auto p-4">
          <input
            className="m-input"
            type="search"
            aria-label={t("m.login_search_country")}
            placeholder={t("m.login_search_country")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul>
            {found.map((o) => (
              <li key={o.code}>
                <button
                  type="button"
                  aria-pressed={o.code === value}
                  onClick={() => {
                    onChange(o.code);
                    close();
                  }}
                  className={cx(
                    "flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left",
                    o.code === value && "bg-brand-50",
                  )}
                >
                  <span className="text-2xl" aria-hidden>{countryFlag(o.code)}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{o.name}</span>
                  <span className="text-sm text-ink-mute">{o.dial}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </BottomSheet>
    </>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="pt-2 text-sm font-bold text-brand-600">{children}</h2>;
}

export function AuthButton({
  busy,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  const { t } = useI18n();
  return (
    <button
      type="submit"
      {...props}
      aria-busy={busy}
      className="native-pressable flex min-h-[54px] w-full items-center justify-center rounded-2xl bg-brand-500 px-5 text-base font-semibold text-white disabled:bg-[var(--surface-variant)] disabled:text-ink-mute"
    >
      {busy ? (
        <span role="status" aria-label={t("m.parity_g_loading")} className="h-[22px] w-[22px] animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        children
      )}
    </button>
  );
}
