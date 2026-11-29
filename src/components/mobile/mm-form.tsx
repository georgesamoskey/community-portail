"use client";

/** Briques de paiement communes aux écrans cotisation, tontine et paiement. */

import type { ReactNode } from "react";
import { BffError } from "@/lib/bff-fetch";
import { splitPhone } from "@/lib/cotisation-form";
import { useI18n } from "@/lib/i18n/context";
import {
  providerLabel,
  providerOptionKey,
  providerSlug,
  type MmProvider,
} from "@/lib/mm-market";
import { resolveOperatorLogo } from "@/lib/pawapay-logos";
import { money } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { OperatorLogo } from "@/components/operator-logo";

export type Fee = {
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  appliedBps: number;
  appliedFlat: number;
};

/**
 * Le serveur a peut-être reçu la demande : réseau coupé, délai ou erreur 5xx.
 * Il ne faut alors ni rejouer ni annoncer un échec.
 */
export function isUncertain(e: unknown): boolean {
  return (
    e instanceof TypeError ||
    (e instanceof BffError && (e.status === 0 || e.status >= 500))
  );
}

export function Choice({
  selected,
  onClick,
  title,
  subtitle,
  leading,
  gold,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  gold?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cx(
        "flex min-h-14 w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left",
        !selected && "border-[var(--outline-variant)] bg-surface",
        selected && !gold && "border-brand-500 bg-brand-50",
        selected && gold && "border-[#d4a017] bg-[#d4a017]/10",
      )}
    >
      <span
        aria-hidden
        className={cx(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
          selected
            ? gold
              ? "bg-[#d4a017]"
              : "bg-brand-500"
            : "bg-[var(--surface-variant)] ring-1 ring-inset ring-[var(--outline-variant)]",
        )}
      >
        {selected ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
      </span>
      {leading}
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{title}</span>
        {subtitle ? (
          <span className="block truncate text-xs text-ink-mute">{subtitle}</span>
        ) : null}
      </span>
    </button>
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: "error" | "warn" | "ok";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "rounded-xl p-3.5 text-sm",
        tone === "error" && "bg-[#c0392b]/10 text-[#a32d21] dark:text-[#ff9d9a]",
        tone === "warn" && "bg-[#d4a017]/15 text-[#8a6910] dark:text-[#f0c040]",
        tone === "ok" && "bg-[#27ae60]/15 text-[#1c7a43] dark:text-[#6fd99b]",
      )}
    >
      {children}
    </p>
  );
}

export function ProviderChoices({
  providers,
  selected,
  onSelect,
  loading,
  error,
}: {
  providers: MmProvider[];
  selected?: MmProvider;
  onSelect: (key: string) => void;
  loading: boolean;
  error: string | null;
}) {
  const { t } = useI18n();
  return (
    <div role="radiogroup" aria-label={t("m.declare_provider_section")} className="space-y-2">
      <p className="text-sm font-medium text-ink">{t("m.declare_provider_section")}</p>
      {providers.length === 0 ? (
        <p className="text-xs text-ink-mute">
          {loading ? t("m.momo_providers_loading") : (error ?? t("payments.noProviders"))}
        </p>
      ) : null}
      {providers.map((p) => (
        <Choice
          key={providerOptionKey(p)}
          gold
          selected={p === selected}
          onClick={() => onSelect(providerOptionKey(p))}
          title={providerLabel(p)}
          subtitle={p.network ?? undefined}
          leading={
            <OperatorLogo
              slug={providerSlug(p)}
              network={p.network}
              apiLogoUrl={resolveOperatorLogo({
                slug: providerSlug(p),
                network: p.network,
                apiLogoUrl: p.logoUrl,
              })}
              label={providerLabel(p)}
              size="sm"
            />
          }
        />
      ))}
    </div>
  );
}

export function PhoneField({
  dial,
  local,
  error,
  onChange,
}: {
  dial: string;
  local: string;
  error: string | null;
  onChange: (next: { dial: string; local: string }) => void;
}) {
  const { t } = useI18n();
  return (
    <div>
      <label htmlFor="mm-phone" className="text-sm font-medium text-ink">
        {t("m.momo_phone_label")}
      </label>
      <div className={cx("m-input mt-1.5 flex items-center gap-2", error && "!border-[#c0392b]")}>
        <span className="font-bold">{dial}</span>
        <input
          id="mm-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          className="min-w-0 flex-1 bg-transparent outline-none"
          aria-invalid={!!error}
          value={local}
          onChange={(e) => onChange(splitPhone(e.target.value, dial))}
        />
      </div>
      {error ? (
        <p role="alert" className="mt-1 px-1 text-xs text-[#c0392b]">{error}</p>
      ) : null}
    </div>
  );
}

export function FeeCard({ fee, currency }: { fee: Fee | null; currency: string }) {
  const { t, locale } = useI18n();
  if (!fee) return null;
  const rows: Array<[string, number]> = [
    [t("m.fee_breakdown_gross"), fee.grossAmount],
    [
      t(
        fee.appliedFlat > 0
          ? "m.fee_breakdown_platform_fee_with_flat"
          : "m.fee_breakdown_platform_fee_simple",
        {
          a: `${(fee.appliedBps / 100).toLocaleString(locale)}%`,
          b: money(fee.appliedFlat, currency),
        },
      ),
      fee.feeAmount,
    ],
    [t("m.fee_breakdown_net_pool"), fee.netAmount],
  ];
  return (
    <div className="space-y-1 rounded-xl bg-[#0e9aa7]/10 p-3 text-xs text-ink">
      <p className="pb-1 text-sm font-semibold">
        {t("m.fee_breakdown_section_title").trim()}
      </p>
      <dl className="space-y-1">
        {rows.map(([label, n], i) => (
          <div key={i} className={cx("flex justify-between gap-3", i === 2 && "text-sm font-bold")}>
            <dt>{label}</dt>
            <dd className="tabular-nums">{money(n, currency)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
