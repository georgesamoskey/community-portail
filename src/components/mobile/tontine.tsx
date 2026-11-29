"use client";

/** Blocs des écrans tontine (`TontineListScreen`, `TontineHeader`). */

import { useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { displayCurrency } from "@/lib/mm-market";
import { nativeShare } from "@/lib/native";
import { money } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { IconChevron, IconGroup } from "./material";

export type TontineSummary = {
  id?: string;
  title?: string;
  name?: string;
  description?: string;
  status?: string;
  type?: string;
  contributionAmount?: number;
  currency?: string;
  country?: string;
  seats?: number;
  frequency?: string;
  orderStrategy?: string;
  currentRoundIndex?: number | null;
  invitationCode?: string | null;
};

const DOT: Record<string, string> = {
  active: "bg-[#27ae60]",
  open: "bg-[#27ae60]",
  recruiting: "bg-[#e67e22]",
  completed: "bg-[#5e7cf7]",
  cancelled: "bg-[#c0392b]",
  defaulted: "bg-[#c0392b]",
};

/** Statut d'une tontine, d'un membre ou d'un tour, traduit. */
export function TontineBadge({
  kind = "status",
  value,
}: {
  kind?: "status" | "member" | "round";
  value?: string;
}) {
  const { t } = useI18n();
  const key = value?.toLowerCase();
  if (!key) return null;
  const label = t(`m.tontine_${kind}_${key}`);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--surface-variant)] px-2.5 py-1 text-xs font-semibold text-ink">
      <span className={cx("h-2 w-2 rounded-full", DOT[key] ?? "bg-[#546e8a]")} />
      {label.startsWith("m.") ? value : label}
    </span>
  );
}

function useFrequency() {
  const { t } = useI18n();
  return (value?: string) =>
    value ? t(`m.tontine_frequency_${value.toLowerCase()}`) : "—";
}

export function TontineRow({ item }: { item: TontineSummary }) {
  const { t } = useI18n();
  const frequency = useFrequency();
  const seats = item.seats ?? 0;
  const round =
    item.status?.toLowerCase() === "active" && item.currentRoundIndex != null
      ? t("m.tontine_detail_current_round", { a: item.currentRoundIndex, b: seats })
      : null;
  return (
    <Link
      href={`/app/tontines/${item.id}`}
      className="m-card native-pressable flex items-center gap-3.5 !rounded-[20px] p-4"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--primary-container)] text-[color:var(--on-primary-container)]">
        <IconGroup className="h-6 w-6" />
      </span>
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="line-clamp-2 block text-base font-semibold text-ink">
          {item.title ?? item.name}
        </span>
        <span className="flex items-center gap-1.5">
          <TontineBadge value={item.status} />
          {item.type?.toLowerCase() === "asca" ? (
            <span className="text-xs font-bold text-brand-500">ASCA</span>
          ) : null}
        </span>
        <span className="block text-sm text-ink-mute">
          <b className="text-brand-500">
            {money(item.contributionAmount, displayCurrency(item.currency, item.country))}
          </b>
          {"  ·  "}
          {frequency(item.frequency)}
        </span>
        <span className="block text-xs text-ink-mute">
          {[t("m.tontine_list_seats", { a: seats }), round].filter(Boolean).join("  ·  ")}
        </span>
      </span>
      <IconChevron className="h-6 w-6 text-ink-mute" />
    </Link>
  );
}

export function TontineHeaderCard({
  tontine,
  acceptedCount,
  showCode,
}: {
  tontine: TontineSummary;
  acceptedCount: number;
  showCode: boolean;
}) {
  const { t } = useI18n();
  const frequency = useFrequency();
  const [copied, setCopied] = useState(false);
  const title = tontine.title ?? tontine.name ?? t("m.tontine_detail_title_fallback");
  const status = tontine.status?.toLowerCase();
  const recruiting = status === "recruiting" || status === "draft";
  const seats = tontine.seats ?? 0;
  const code = tontine.invitationCode;
  const tiles: Array<[string, string]> = [
    [
      t("m.tontine_header_stat_amount"),
      money(tontine.contributionAmount, displayCurrency(tontine.currency, tontine.country)),
    ],
    [t("m.tontine_header_stat_frequency"), frequency(tontine.frequency)],
    [t("m.tontine_header_stat_seats"), `${acceptedCount}/${seats}`],
  ];
  return (
    <section className="m-card space-y-3 p-4">
      <div className="flex items-center gap-2">
        <h2 className="line-clamp-2 flex-1 text-lg font-semibold text-ink">{title}</h2>
        {tontine.type?.toLowerCase() === "asca" ? (
          <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-600">ASCA</span>
        ) : null}
        <TontineBadge value={tontine.status} />
      </div>
      {tontine.description && tontine.description.trim() !== title.trim() ? (
        <p className="text-sm text-ink-mute">{tontine.description}</p>
      ) : null}
      <dl className="grid grid-cols-3 gap-2">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-[var(--surface-variant)] px-2 py-2.5 text-center">
            <dt className="text-[11px] text-ink-mute">{label}</dt>
            <dd className="text-sm font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {recruiting && seats > 0 ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--outline-variant)]">
          <div className="h-full bg-brand-500" style={{ width: `${Math.min(100, (acceptedCount / seats) * 100)}%` }} />
        </div>
      ) : null}
      {tontine.currentRoundIndex != null && status === "active" ? (
        <p className="text-xs text-brand-600">
          {t("m.tontine_detail_current_round", { a: tontine.currentRoundIndex, b: seats })}
        </p>
      ) : null}
      {tontine.orderStrategy ? (
        <p className="text-xs text-ink-mute">
          {t("m.tontine_header_strategy", {
            a: t(`m.tontine_strategy_${tontine.orderStrategy.toLowerCase()}`),
          })}
        </p>
      ) : null}
      {showCode && code ? (
        <div className="space-y-2 border-t border-[var(--outline-variant)] pt-3">
          <p className="text-xs text-ink-mute">{t("m.tontine_invitation_code_help")}</p>
          <button
            type="button"
            className="min-h-12 w-full rounded-[14px] bg-brand-500 text-sm font-semibold text-white"
            onClick={() => {
              const url = `${window.location.origin}/invite/${code}`;
              void nativeShare({ title, url, text: t("invite.shareText", { title, url }) });
            }}
          >
            {t("m.tontine_invitation_share_link")}
          </button>
          <button
            type="button"
            className="min-h-11 w-full text-xs font-semibold text-ink"
            onClick={() => {
              void navigator.clipboard?.writeText(code).then(() => setCopied(true));
            }}
          >
            {t("m.tontine_invitation_code_label")} · <span className="font-mono tracking-widest">{code}</span> {copied ? "✓" : "⧉"}
          </button>
        </div>
      ) : null}
    </section>
  );
}

export function InvitationBanner({
  busy,
  onAccept,
  onDecline,
}: {
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const { t } = useI18n();
  return (
    <section className="space-y-2 rounded-2xl bg-[var(--secondary-container)] p-4 text-[color:var(--on-secondary-container)]">
      <p className="text-sm font-semibold">{t("m.tontine_invited_banner_title")}</p>
      <p className="text-xs">{t("m.tontine_invited_banner_subtitle")}</p>
      <div className="flex gap-2 pt-1">
        <button type="button" disabled={busy} onClick={onDecline} className="min-h-12 flex-1 rounded-full border border-current text-sm font-semibold">
          {t("m.tontine_invited_decline")}
        </button>
        <button type="button" disabled={busy} onClick={onAccept} className="min-h-12 flex-1 rounded-full bg-brand-500 text-sm font-semibold text-white">
          {t("m.tontine_detail_accept_invitation")}
        </button>
      </div>
    </section>
  );
}
