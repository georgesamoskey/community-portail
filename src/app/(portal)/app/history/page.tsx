"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { useBff } from "@/lib/use-bff";
import { LocalDataHint } from "@/components/offline-ui";
import { ContributionsHistory } from "@/components/contributions-history";
import {
  ModernContributionCard,
  type ContributionSummary,
} from "@/components/mobile/contribution-card";
import {
  CardSkeletons,
  EmptyState,
  IconInbox,
  SectionHeader,
} from "@/components/mobile/material";

/** `HistoryScreen` (app Android), suivi du détail de mes cotisations. */
export default function HistoryPage() {
  const { t } = useI18n();
  const mine = useBff<{
    created?: ContributionSummary[];
    participated?: ContributionSummary[];
  }>("/contributions/my-contributions");
  const created = mine.data?.created ?? [];
  const participated = mine.data?.participated ?? [];
  const sections = [
    [t("m.history_section_created"), created] as const,
    [t("m.history_section_participating"), participated] as const,
  ].filter(([, rows]) => rows.length > 0);

  return (
    <div className="mx-auto max-w-2xl space-y-2">
      <LocalDataHint show={mine.fromCache} />
      {mine.loading && sections.length === 0 ? (
        <CardSkeletons n={5} />
      ) : sections.length === 0 ? (
        <EmptyState
          icon={IconInbox}
          title={t("m.history_empty_title")}
          description={mine.error ?? t("history.emptyHint")}
          action={
            <Link href="/app/contributions" className="inline-flex min-h-12 items-center px-4 text-sm font-semibold text-brand-500">
              {t("m.contributions_all_title")}
            </Link>
          }
        />
      ) : (
        sections.map(([label, rows]) => (
          <section key={label} className="space-y-2">
            <SectionHeader title={label} />
            {rows.map((c) => (
              <ModernContributionCard key={c.id} item={c} cta={t("m.contribution_cta_view")} />
            ))}
          </section>
        ))
      )}
      <div className="pt-4">
        <ContributionsHistory />
      </div>
    </div>
  );
}
