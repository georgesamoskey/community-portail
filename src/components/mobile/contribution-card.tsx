"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { displayCurrency } from "@/lib/mm-market";
import { money } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { haptic } from "@/lib/native";
import { IconChevron, IconGroup } from "./material";

/** Champs de `ContributionResponseDto` (serveur). */
export type ContributionSummary = {
  id: string;
  title?: string;
  description?: string | null;
  status?: string;
  isPublic?: boolean;
  financialGoal?: number | string | null;
  totalCollected?: number | string | null;
  participantCount?: number;
  currency?: string;
  country?: string;
};

const STATUS_KEY: Record<string, string> = {
  closed: "m.status_closed",
  draft: "m.status_draft",
  archived: "m.status_archived",
};

/** Équivalent de `ModernContributionCard` (HomeScreen.kt). */
export function ModernContributionCard({
  item,
  cta,
  filled,
}: {
  item: ContributionSummary;
  cta: string;
  /** Appel à l'action mis en avant (cagnotte à rejoindre). */
  filled?: boolean;
}) {
  const { t } = useI18n();
  const goal = Number(item.financialGoal ?? 0);
  const collected = Number(item.totalCollected ?? 0);
  const ratio = goal > 0 ? Math.min(1, Math.max(0, collected / goal)) : 0;
  const currency = displayCurrency(item.currency, item.country);
  const status = STATUS_KEY[item.status?.toLowerCase() ?? ""];
  const people = item.participantCount ?? 0;

  return (
    <Link
      href={`/app/contributions/${item.id}`}
      onClick={() => haptic("selection")}
      className="m-card native-pressable px-4 pb-1.5 pt-3.5"
    >
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-base font-semibold text-ink">
          {item.title ?? item.id.slice(0, 8)}
        </p>
        {status ? (
          <span className="rounded-full bg-[var(--surface-variant)] px-2.5 py-0.5 text-[11px] font-semibold text-ink-soft">
            {t(status)}
          </span>
        ) : null}
        {item.isPublic === false ? (
          <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700">
            {t("m.contribution_private")}
          </span>
        ) : null}
      </div>
      {item.description ? (
        <p className="truncate text-xs text-ink-mute">{item.description}</p>
      ) : null}

      {goal > 0 ? (
        <div className="mt-3">
          <div className="flex items-end justify-between gap-2 tabular-nums">
            <span className="truncate text-sm font-semibold text-ink">
              {money(collected, currency)}
            </span>
            <span className="text-sm font-semibold text-brand-500">
              {Math.floor(ratio * 100)} %
            </span>
          </div>
          <div
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface-variant)]"
            role="progressbar"
            aria-valuenow={Math.floor(ratio * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-500 to-[#5e7cf7]"
              style={{ width: `${ratio * 100}%` }}
            />
          </div>
          <p className="mt-1 truncate text-xs tabular-nums text-ink-mute">
            {t("m.home_card_goal_of", { a: money(goal, currency) })}
          </p>
        </div>
      ) : null}

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span
          className={cx(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold",
            people > 0
              ? "bg-brand-50 text-brand-600"
              : "bg-[var(--surface-variant)] text-ink-mute",
          )}
        >
          <IconGroup className="h-3.5 w-3.5" />
          {people <= 0
            ? t("m.participants_be_first")
            : t(
                people === 1
                  ? "m.participants_count_plural_one"
                  : "m.participants_count_plural_other",
                { a: people },
              )}
        </span>
        <span
          className={cx(
            "inline-flex min-h-12 items-center text-sm font-semibold",
            filled ? "text-brand-500" : "text-ink-mute",
          )}
        >
          {cta}
          <IconChevron className="h-[18px] w-[18px]" />
        </span>
      </div>
    </Link>
  );
}
