"use client";

/** Blocs de `ContributionDetailScreen` (app Android). */

import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { money } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { IconGroup, IconPayments, IconPersonAdd } from "./material";

export function ContributionHero({
  title,
  description,
  status,
  isPublic,
}: {
  title: string;
  description?: string;
  status?: string;
  isPublic?: boolean;
}) {
  const { t } = useI18n();
  const key = status?.toLowerCase() ?? "";
  return (
    <section className="mobile-trust-gradient -mx-4 !mt-0 rounded-b-[28px] p-5 text-white sm:-mx-6 md:mx-0 md:rounded-[28px]">
      <p className="flex gap-2 text-[11px] font-semibold">
        {["active", "closed", "draft", "archived"].includes(key) ? (
          <span className="rounded-full bg-white/20 px-2.5 py-0.5">
            {t(`m.status_${key}`)}
          </span>
        ) : null}
        <span className="rounded-full bg-white/20 px-2.5 py-0.5">
          {t(isPublic ? "m.contribution_public" : "m.contribution_private")}
        </span>
      </p>
      <h2 className="mt-3 text-lg font-bold">{title}</h2>
      {description ? (
        <p className="mt-2 text-sm text-white/90">{description}</p>
      ) : null}
    </section>
  );
}

export function SocialActions({
  chatHref,
  onChat,
  onDonate,
  onInvite,
}: {
  chatHref: string | null;
  onChat: () => void;
  onDonate: (() => void) | null;
  onInvite: (() => void) | null;
}) {
  const { t } = useI18n();
  const base =
    "native-pressable flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold";
  const tonal =
    "bg-[var(--secondary-container)] text-[color:var(--on-secondary-container)]";
  return (
    <div className="flex gap-2">
      {chatHref ? (
        <Link href={chatHref} onClick={onChat} className={cx(base, tonal)}>
          <IconGroup />
          <span className="truncate">{t("m.social_action_discuss")}</span>
        </Link>
      ) : null}
      {onDonate ? (
        <button type="button" onClick={onDonate} className={cx(base, "bg-brand-500 text-white")}>
          <IconPayments />
          <span className="truncate">{t("m.social_action_donate_short")}</span>
        </button>
      ) : null}
      {onInvite ? (
        <button type="button" onClick={onInvite} className={cx(base, tonal)}>
          <IconPersonAdd />
          <span className="truncate">{t("m.home_summary_invite")}</span>
        </button>
      ) : null}
    </div>
  );
}

export function ContributionProgress({
  collected,
  goal,
  currency,
  allOrNothing,
  active,
  deadline,
  participants,
  available,
}: {
  collected: number;
  goal: number;
  currency: string;
  allOrNothing: boolean;
  active: boolean;
  deadline?: string;
  participants?: number;
  available?: number;
}) {
  const { t, locale } = useI18n();
  const percent = goal > 0 ? Math.floor((collected / goal) * 100) : 0;
  const end = deadline ? new Date(deadline) : null;
  const msLeft = end ? end.getTime() - Date.now() : 0;
  const days = Math.floor(msLeft / 86_400_000);

  return (
    <>
      <section className="m-card p-4">
        <div className="flex items-end justify-between gap-3 tabular-nums">
          <div>
            <p className="text-xs text-ink-mute">{t("m.contribution_collected")}</p>
            <p className="text-[22px] font-bold text-brand-500">
              {money(collected, currency)}
            </p>
          </div>
          {goal > 0 ? (
            <div className="text-right">
              <p className="text-xs text-ink-mute">{t("m.contribution_goal")}</p>
              <p className="text-base font-medium text-ink">{money(goal, currency)}</p>
            </div>
          ) : null}
        </div>
        {goal > 0 ? (
          <>
            <div
              className="mt-3 h-3 overflow-hidden rounded-full bg-[var(--surface-variant)]"
              role="progressbar"
              aria-valuenow={Math.min(100, percent)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-[#5e7cf7]"
                style={{ width: `${Math.min(100, percent)}%` }}
              />
            </div>
            <p className="mt-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-mute">
              <span>{percent} %</span>
              {allOrNothing ? (
                <span className="rounded-full bg-[#d4a017]/15 px-2.5 py-0.5 text-[11px] text-[#8a6910] dark:text-[#f0c040]">
                  {t("m.all_or_nothing_badge")}
                </span>
              ) : null}
            </p>
          </>
        ) : null}
        {allOrNothing && active && percent < 100 ? (
          <p className="mt-3 rounded-lg bg-[#e07a1b]/10 p-3 text-xs text-[#a4560d] dark:text-[#f5a255]">
            {t("m.all_or_nothing_warning")}
          </p>
        ) : null}
        <p className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-ink-mute">
          {participants != null ? (
            <span>
              {t(participants === 1 ? "m.participants_count_plural_one" : "m.participants_count_plural_other", { a: participants })}
            </span>
          ) : null}
          {available != null ? (
            <span>{t("pots.balance", { amount: money(available, currency) })}</span>
          ) : null}
        </p>
      </section>

      {end && active ? (
        <section className="rounded-2xl bg-[#e07a1b]/10 p-4 text-[#a4560d] dark:text-[#f5a255]">
          <p className="text-sm font-semibold">
            {msLeft <= 0
              ? t("m.urgency_passed")
              : days >= 1
                ? t("m.urgency_days_left", { a: days })
                : t("m.urgency_today")}
          </p>
          <p className="text-xs">
            {t("m.deadline")} : {end.toLocaleDateString(locale)}
          </p>
        </section>
      ) : null}
    </>
  );
}

/** Statistiques chiffrées renvoyées par le serveur, en liste lisible. */
export function StatList({ data }: { data: Record<string, unknown> }) {
  const rows = Object.entries(data).filter(
    ([, v]) => typeof v === "number" || typeof v === "string",
  );
  return (
    <dl className="divide-y divide-ink/[0.06] text-sm">
      {rows.map(([key, value]) => (
        <div key={key} className="flex justify-between gap-3 py-2">
          <dt className="text-ink-mute">
            {key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()}
          </dt>
          <dd className="font-semibold tabular-nums text-ink">
            {typeof value === "number" ? value.toLocaleString() : String(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
