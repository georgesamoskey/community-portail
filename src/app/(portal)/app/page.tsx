"use client";

/**
 * Accueil, dans l'ordre de `HomeTabContent` (app Android) : en-tête, résumé,
 * progression, à traiter, mes cagnottes, cagnottes ouvertes, pour vous,
 * suggestion d'invitation, activité du cercle.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useBff } from "@/lib/use-bff";
import { normalizeList } from "@/lib/portal-api";
import {
  ONBOARDING_STEPS,
  loadChecklist,
  markChecklist,
  touchLastVisit,
  type OnboardingKey,
} from "@/lib/retention";
import { useI18n } from "@/lib/i18n/context";
import { trackRecoEvent } from "@/lib/reco-track";
import { MemberAvatar } from "@/components/member-avatar";
import { type LiveActivityItem } from "@/components/live-activity-list";
import {
  NetworkInviteeRow,
  type NetworkInvitee,
} from "@/components/network-invitee-row";
import { SyncStatusChip } from "@/components/offline-ui";
import {
  ModernContributionCard,
  type ContributionSummary,
} from "@/components/mobile/contribution-card";
import {
  CardSkeletons,
  EmptyState,
  IconAdd,
  IconBell,
  IconCheckCircle,
  IconChevron,
  IconCircle,
  IconInbox,
  IconPayments,
  IconPersonAdd,
  SectionHeader,
} from "@/components/mobile/material";

const PREVIEW = 3;
const AMBASSADOR_TARGET = 5;
const CHECKLIST_HIDDEN = "akiba-home-checklist-hidden";

const STEP_LABEL: Record<OnboardingKey, string> = {
  joined_chat: "m.parity_e_step_chat",
  opened_tontine: "m.parity_e_step_tontine",
  paid_or_cotised: "m.parity_e_step_pay",
  invited_someone: "m.parity_e_step_invite",
};

function list<T>(data: unknown, ...keys: string[]): T[] {
  return Array.isArray(data)
    ? (data as T[])
    : normalizeList<T>(data, [...keys, "items", "data"]);
}

function myContributions(data: unknown): ContributionSummary[] {
  const raw = data as {
    created?: ContributionSummary[];
    participated?: ContributionSummary[];
  } | null;
  const rows =
    raw?.created || raw?.participated
      ? [...(raw.created ?? []), ...(raw.participated ?? [])]
      : list<ContributionSummary>(data, "contributions");
  // Une cagnotte créée peut aussi figurer dans les participations.
  return [...new Map(rows.map((c) => [c.id, c])).values()];
}

export default function PortalHomePage() {
  const router = useRouter();
  const { data: session } = useSession();
  const { t } = useI18n();
  const fullName =
    session?.user?.name ?? session?.user?.preferred_username ?? "";
  const first = fullName.split(/\s+/)[0] || t("m.home_default_member");

  const me = useBff<{ avatar?: string | null }>("/users/me");
  const unreadNotif = useBff<{ count?: number }>("/notifications/unread/count");
  const invitations = useBff<unknown>("/invitations/my-invitations");
  const mine = useBff<unknown>("/contributions/my-contributions");
  const open = useBff<unknown>("/contributions/public?limit=24");
  const reco = useBff<unknown>("/recommendations/contributions");
  const invitees = useBff<unknown>("/recommendations/invitees?limit=4");
  const engagement = useBff<{ currentStreak?: number }>("/engagement/me");
  const badges = useBff<{ earned?: number; total?: number }>(
    "/engagement/me/badges",
  );
  const referral = useBff<{ acceptedCount?: number }>("/referral/me/cercle");
  const activity = useBff<unknown>("/chat/live-activity/me?limit=12");

  const [checklist, setChecklist] = useState<
    Partial<Record<OnboardingKey, boolean>>
  >({});
  const [checklistHidden, setChecklistHidden] = useState(true);
  const [daysAway, setDaysAway] = useState(0);
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => {
    setChecklist(loadChecklist());
    setChecklistHidden(localStorage.getItem(CHECKLIST_HIDDEN) === "1");
    setDaysAway(touchLastVisit().daysSince ?? 0);
  }, []);

  const myPots = useMemo(() => myContributions(mine.data), [mine.data]);
  const myIds = useMemo(() => new Set(myPots.map((c) => c.id)), [myPots]);
  const openPots = list<ContributionSummary>(open.data, "contributions");
  const recommendations = list<{
    id?: string;
    title?: string;
    description?: string;
    score?: number;
    algorithm?: string;
  }>(reco.data, "recommendations", "contributions").filter(
    (r) => r.id && r.title && !dismissed.includes(r.id),
  );
  const invitee = list<NetworkInvitee>(invitees.data, "invitees").find(
    (u) => u.userId,
  );
  const activityRows = list<LiveActivityItem>(activity.data)
    .filter((a) => a.content?.trim())
    .slice(0, PREVIEW);
  const pendingInvites = list<{ status?: string }>(
    invitations.data,
    "invitations",
  ).filter((i) => (i.status ?? "pending").toLowerCase() === "pending").length;

  const unread = unreadNotif.data?.count ?? 0;
  const streak = engagement.data?.currentStreak ?? 0;
  const done = ONBOARDING_STEPS.filter((s) => checklist[s.key]).length;
  const complete = done === ONBOARDING_STEPS.length;

  const summary = [
    t(
      myPots.length === 1
        ? "m.home_summary_contributions_one"
        : "m.home_summary_contributions_other",
      { a: myPots.length },
    ),
    streak > 0 ? t("m.home_summary_streak", { a: streak }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const progress = [
    badges.data?.total
      ? t("m.parity_h_badges_count", {
          a: badges.data.earned ?? 0,
          b: badges.data.total,
        })
      : null,
    streak > 0 ? t("m.parity_h_badges_streak", { a: streak }) : null,
    t("m.parity_e_viral_ambassador", {
      a: referral.data?.acceptedCount ?? 0,
      b: AMBASSADOR_TARGET,
    }),
  ]
    .filter(Boolean)
    .join(" · ");

  const actions = [
    { href: "/app/contributions#create", label: t("m.create_short"), Icon: IconAdd },
    { href: "/app/contributions", label: t("m.home_summary_contribute"), Icon: IconPayments },
    { href: "/app/referral", label: t("m.home_summary_invite"), Icon: IconPersonAdd },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-2">
      <header className="sticky top-0 z-30 -mx-4 -mt-6 flex items-center gap-3 bg-background px-4 py-3 md:static">
        <Link
          href="/app/profile"
          aria-label={t("nav.profile")}
          className="inline-flex h-12 w-12 items-center justify-center"
        >
          <MemberAvatar
            name={fullName || "?"}
            avatarUrl={me.data?.avatar}
            size="md"
            className="!h-9 !w-9 [&>span]:!rounded-full"
          />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold text-ink">
          {t("m.home_greeting_named", { a: first })}
        </h1>
        <span className="md:hidden">
          <SyncStatusChip />
        </span>
        <Link
          href="/app/notifications"
          aria-label={t("nav.notifications")}
          className="relative inline-flex h-12 w-12 items-center justify-center text-ink md:hidden"
        >
          <IconBell className="h-6 w-6" />
          {unread > 0 ? (
            <span className="absolute right-1 top-1.5 min-w-4 rounded-full bg-[#c0392b] px-1 text-center text-[10px] font-bold leading-4 text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Link>
      </header>

      <section className="rounded-2xl bg-[var(--primary-container)] p-4 text-[color:var(--on-primary-container)]">
        <p className="text-sm font-semibold">{t("m.home_summary_title")}</p>
        <p className="mt-3 text-base font-semibold">{summary}</p>
        <div className="mt-3 flex gap-2">
          {actions.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className="native-pressable flex min-h-12 flex-1 items-center justify-center gap-1 rounded-full bg-[var(--secondary-container)] px-2 text-sm font-semibold text-[color:var(--on-secondary-container)]"
            >
              <Icon />
              <span className="truncate">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      <Link href="/app/engagement" className="m-card native-pressable p-3.5">
        <span className="flex min-h-12 items-center gap-2">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">
              {t("m.home_progress_title")}
            </span>
            <span className="line-clamp-2 text-xs text-ink-mute">{progress}</span>
          </span>
          <IconChevron className="h-6 w-6 text-ink-mute" />
        </span>
      </Link>

      {daysAway >= 1 ? (
        <div className="m-card p-3.5">
          <p className="text-sm font-semibold text-ink">
            {t("m.parity_e_back_title")}
          </p>
          <p className="text-xs text-ink-mute">
            {t(daysAway >= 7 ? "m.parity_e_back_long" : "m.parity_e_back_days", {
              a: daysAway,
            })}
          </p>
        </div>
      ) : null}

      {pendingInvites > 0 ? (
        <Link
          href="/app/invitations"
          className="m-card native-pressable flex items-center gap-1 p-3.5"
        >
          <span className="flex-1 text-sm font-semibold text-ink">
            {t("m.parity_e_invites_banner", { a: pendingInvites })}
          </span>
          <span className="text-sm font-semibold text-brand-500">
            {t("m.parity_e_invites_open")}
          </span>
          <IconChevron className="h-6 w-6 text-brand-500" />
        </Link>
      ) : null}

      {!checklistHidden ? (
        <section className="m-card p-3.5">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 text-sm font-semibold text-ink">
              {t("m.parity_e_check_title")}
            </h2>
            <span className="text-xs text-ink-mute">
              {t("m.parity_e_check_progress", {
                a: done,
                b: ONBOARDING_STEPS.length,
              })}
            </span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--outline-variant)]">
            <div
              className="h-full bg-brand-500"
              style={{ width: `${(done / ONBOARDING_STEPS.length) * 100}%` }}
            />
          </div>
          <ul>
            {ONBOARDING_STEPS.map((step) => (
              <li key={step.key}>
                <button
                  type="button"
                  className="flex min-h-12 w-full items-center gap-2.5 text-left text-sm text-ink"
                  onClick={() => {
                    markChecklist(step.key);
                    router.push(
                      step.key === "invited_someone" ? "/app/referral" : step.href,
                    );
                  }}
                >
                  {checklist[step.key] ? (
                    <IconCheckCircle className="h-6 w-6 text-brand-500" />
                  ) : (
                    <IconCircle className="h-6 w-6 text-ink-faint" />
                  )}
                  {t(STEP_LABEL[step.key])}
                </button>
              </li>
            ))}
          </ul>
          {complete ? (
            <>
              <p className="text-xs text-brand-500">{t("m.parity_e_check_done")}</p>
              <button
                type="button"
                className="min-h-12 px-2 text-sm font-semibold text-brand-500"
                onClick={() => {
                  localStorage.setItem(CHECKLIST_HIDDEN, "1");
                  setChecklistHidden(true);
                }}
              >
                {t("m.parity_e_check_hide")}
              </button>
            </>
          ) : null}
        </section>
      ) : null}

      {myPots.length > 0 ? (
        <section className="space-y-3">
          <SectionHeader title={t("m.home_section_mine")} />
          {myPots.slice(0, PREVIEW).map((c) => (
            <ModernContributionCard
              key={c.id}
              item={c}
              cta={t("m.contribution_cta_view")}
            />
          ))}
        </section>
      ) : null}

      <section className="space-y-3">
        <SectionHeader title={t("m.home_section_available")} />
        {open.loading && openPots.length === 0 ? (
          <CardSkeletons />
        ) : openPots.length === 0 ? (
          <EmptyState
            icon={IconInbox}
            title={t("m.empty_no_contributions_title")}
            description={open.error ?? t("m.empty_no_contributions_desc")}
            action={
              <button
                type="button"
                className="min-h-12 px-4 text-sm font-semibold text-brand-500"
                onClick={() => void open.refresh()}
              >
                {t("m.action_retry")}
              </button>
            }
          />
        ) : (
          <>
            {openPots.slice(0, PREVIEW).map((c) => (
              <ModernContributionCard
                key={c.id}
                item={c}
                filled={!myIds.has(c.id)}
                cta={t(
                  myIds.has(c.id)
                    ? "m.contribution_cta_view"
                    : "m.contribution_cta_join",
                )}
              />
            ))}
            {openPots.length > PREVIEW ? (
              <Link
                href="/app/contributions"
                className="flex min-h-12 items-center justify-center rounded-[14px] border border-[var(--outline-variant)] text-sm font-semibold text-brand-500"
              >
                {t("m.home_see_more", { a: openPots.length })}
              </Link>
            ) : null}
          </>
        )}
      </section>

      {recommendations.length > 0 ? (
        <section>
          <SectionHeader title={t("m.home_recommendations_title")} />
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {recommendations.map((r) => (
              <li key={r.id} className="relative w-64 shrink-0 snap-start">
                <Link
                  href={`/app/contributions/${r.id}`}
                  className="m-card native-pressable h-full p-4 pr-11"
                  onClick={() =>
                    void trackRecoEvent({
                      targetType: "contribution",
                      targetId: r.id!,
                      eventType: "click",
                      servedScore: r.score,
                      algorithm: r.algorithm,
                    })
                  }
                >
                  <span className="line-clamp-2 text-sm font-semibold text-ink">
                    {r.title}
                  </span>
                  <span className="line-clamp-2 text-xs text-ink-mute">
                    {r.description}
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label={t("common.close")}
                  className="absolute right-0 top-0 h-11 w-11 text-ink-mute"
                  onClick={() => {
                    void trackRecoEvent({
                      targetType: "contribution",
                      targetId: r.id!,
                      eventType: "refuse",
                      servedScore: r.score,
                      algorithm: r.algorithm,
                    });
                    setDismissed((d) => [...d, r.id!]);
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {invitee ? <NetworkInviteeRow person={invitee} compact /> : null}

      {activityRows.length > 0 ? (
        <section className="m-card p-3.5">
          <Link href="/app/chat" className="flex min-h-12 items-center gap-1">
            <h2 className="flex-1 text-sm font-semibold text-ink">
              {t("m.parity_e_activity_title")}
            </h2>
            <span className="text-sm font-semibold text-brand-500">
              {t("m.parity_h_activity_open_chat")}
            </span>
            <IconChevron className="h-6 w-6 text-brand-500" />
          </Link>
          <ul>
            {activityRows.map((a, i) => {
              const actor = a.actorName?.trim() ?? "";
              const content = a.content!.trim();
              const text =
                !actor || content.toLowerCase().startsWith(actor.toLowerCase())
                  ? content
                  : `${actor} : ${content}`;
              return (
                <li key={a.id ?? i}>
                  <Link
                    href={a.roomId ? `/app/chat?room=${a.roomId}` : "/app/chat"}
                    className="flex min-h-12 items-center gap-2.5"
                  >
                    <MemberAvatar name={actor || text} size="xs" />
                    <span className="line-clamp-2 text-xs text-ink">{text}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
