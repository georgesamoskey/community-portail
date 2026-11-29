"use client";

/** `EngagementScreen` (app Android). */

import { useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useBff } from "@/lib/use-bff";
import { useAction } from "@/lib/use-action";
import { normalizeList } from "@/lib/portal-api";
import { levelProgress } from "@/lib/engagement";
import { cx } from "@/lib/cx";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import {
  CardSkeletons,
  IconBell,
  SectionHeader,
} from "@/components/mobile/material";
import { MButton } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

type Me = {
  level?: number;
  totalPoints?: number;
  pointsToNextLevel?: number;
  currentStreak?: number;
  longestStreak?: number;
  streakAtRisk?: boolean;
};

type Badge = { type?: string; name?: string; icon?: string; earned?: boolean };

type Challenge = {
  id?: string;
  title?: string;
  name?: string;
  progress?: number;
  target?: number;
};

type Leader = {
  rank?: number;
  userId?: string;
  fullName?: string;
  userName?: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  totalPoints?: number;
  points?: number;
  currentStreak?: number;
  longestStreak?: number;
};

const rows = (data: unknown) =>
  normalizeList<Leader>(data, ["items", "leaderboard", "data", "results"]);

function Metric({ title, value, sub }: { title: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl bg-[var(--surface-variant)] p-3">
      <p className="text-xs font-medium text-ink-mute">{title}</p>
      <p className="truncate text-base font-bold text-ink">{value}</p>
      <p className="line-clamp-2 text-[11px] text-ink-mute">{sub}</p>
    </div>
  );
}

function RankRow({
  rank,
  label,
  value,
  highlight,
}: {
  rank: number;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <li className={cx("m-card flex items-center gap-3 p-3 text-sm", highlight && "bg-brand-50")}>
      <span className="w-8 shrink-0 font-bold text-brand-600">#{rank}</span>
      <span className="min-w-0 flex-1 truncate text-ink">{label}</span>
      <span className="shrink-0 font-semibold tabular-nums text-ink">{value}</span>
    </li>
  );
}

export default function EngagementPage() {
  const { t } = useI18n();
  const me = useBff<Me>("/engagement/me");
  const badges = useBff<{ badges?: Badge[] }>("/engagement/me/badges");
  const challenges = useBff<{ active?: Challenge[] }>("/engagement/me/challenges");
  const board = useBff<unknown>("/engagement/leaderboard?limit=10");
  const streaks = useBff<unknown>("/engagement/leaderboard/streaks?limit=10");
  const credit = useBff<{ score?: number | null; tier?: string | null }>("/engagement/me/credit");
  const trust = useBff<{
    found?: boolean;
    trustRank?: number;
    inDegree?: number;
    outDegree?: number;
  }>("/engagement/me/trust");
  const preview = useBff<{ title?: string; body?: string } | null>(
    "/engagement/me/notifications/preview",
  );
  const action = useAction();
  const [refused, setRefused] = useState<string | null>(null);

  const protect = () => {
    setRefused(null);
    void action.mutate<{ success?: boolean; message?: string }>(
      "/engagement/me/protect-streak",
      { method: "POST" },
      {
        celebrate: false,
        onDone: (result) => {
          // Le serveur répond 200 même quand les points manquent.
          if (result.success === false) setRefused(result.message ?? t("common.error"));
          void me.refresh();
        },
      },
    );
  };

  const data = me.data;
  const earned = (badges.data?.badges ?? []).filter((b) => b.earned);
  const active = (challenges.data?.active ?? []).filter((c) => c.title ?? c.name);
  const leaders = rows(board.data);
  const streakRows = rows(streaks.data);
  const trusted = trust.data?.found ? trust.data : null;

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar title={t("m.engagement_screen_title")} back="/app/profile" />

      {me.loading ? <CardSkeletons /> : null}
      {me.error ? <Notice tone="error">{me.error}</Notice> : null}

      {data ? (
        <section className="mobile-trust-gradient rounded-[20px] p-[18px] text-white">
          <h2 className="text-xl font-bold">
            {t("m.engagement_level_points", { a: data.level ?? 1, b: data.totalPoints ?? 0 })}
          </h2>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/30">
            <div
              className="h-full rounded-full bg-white transition-[width] duration-700"
              style={{ width: `${levelProgress(data.totalPoints, data.pointsToNextLevel) * 100}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-white/85">{t("m.engagement_level_progress_hint")}</p>
          <p className={cx("mt-3.5 inline-block rounded-full px-3 py-1.5 text-xs font-medium", data.streakAtRisk ? "bg-[#e07a1b]/40" : "bg-white/20")}>
            🔥 {t("m.engagement_streak_detail", { a: data.currentStreak ?? 0, b: data.longestStreak ?? 0 })}
          </p>
        </section>
      ) : null}

      {data?.streakAtRisk ? (
        <MButton variant="outlined" className="w-full" disabled={action.busy} onClick={protect}>
          {t("m.engagement_protect_streak")}
        </MButton>
      ) : null}
      {refused ? <Notice tone="warn">{refused}</Notice> : null}
      {action.error ? <Notice tone="error">{action.error}</Notice> : null}

      {credit.data ? (
        <div className="grid grid-cols-2 gap-2.5">
          <Metric
            title={t("m.engagement_credit_title")}
            value={credit.data.tier ?? (credit.data.score != null ? String(Math.round(credit.data.score)) : "—")}
            sub={t("m.engagement_credit_body", {
              a: credit.data.score ?? "—",
              b: credit.data.tier ?? "—",
            })}
          />
          <Metric
            title={t("m.engagement_trust_title")}
            value={trusted?.trustRank != null ? Number(trusted.trustRank).toFixed(2) : "—"}
            sub={
              trusted
                ? t("m.engagement_trust_body", {
                    a: Number(trusted.trustRank ?? 0).toFixed(2),
                    b: trusted.inDegree ?? 0,
                    c: trusted.outDegree ?? 0,
                  })
                : "—"
            }
          />
        </div>
      ) : null}

      {earned.length > 0 ? (
        <>
          <SectionHeader title={t("m.engagement_badges_title")} />
          <ul className="flex gap-2 overflow-x-auto pb-1">
            {earned.map((b) => (
              <li key={b.type} className="shrink-0 rounded-lg border border-[var(--outline-variant)] bg-surface px-3 py-1.5 text-sm text-ink">
                {`${b.icon ?? "🏆"} ${b.name ?? b.type ?? ""}`}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {active.length > 0 ? (
        <>
          <SectionHeader title={t("m.engagement_challenges_title")} />
          {active.map((c, i) => {
            const target = Number(c.target) || 0;
            const progress = Number(c.progress) || 0;
            const ratio = target > 0 ? Math.min(1, progress / target) : 0;
            return (
              <div key={c.id ?? i} className="m-card space-y-2 p-3">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{c.title ?? c.name}</p>
                  {target > 0 ? <span className="text-xs font-medium text-brand-600">{`${progress}/${target}`}</span> : null}
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-brand-50">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${ratio * 100}%` }} />
                </div>
              </div>
            );
          })}
        </>
      ) : null}

      {leaders.length > 0 ? (
        <>
          <SectionHeader title={t("m.engagement_leaderboard_title")} />
          <ol className="space-y-2">
            {leaders.map((r, i) => (
              <RankRow
                key={r.userId ?? i}
                rank={i + 1}
                label={
                  r.fullName ||
                  r.userName ||
                  r.name ||
                  `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim() ||
                  `#${i + 1}`
                }
                value={`${r.totalPoints ?? r.points ?? "—"} pts`}
              />
            ))}
          </ol>
        </>
      ) : null}

      {streakRows.length > 0 ? (
        <>
          <SectionHeader title={t("m.engagement_streak_leaderboard_title")} />
          <ol className="space-y-2">
            {streakRows.map((r, i) => (
              <RankRow
                key={r.userId ?? i}
                rank={r.rank ?? i + 1}
                label={t("m.engagement_streak_short", {
                  a: r.currentStreak ?? 0,
                  b: r.longestStreak ?? 0,
                })}
                value={`${r.currentStreak ?? 0}🔥`}
                highlight={(r.rank ?? i + 1) <= 3}
              />
            ))}
          </ol>
        </>
      ) : null}

      {preview.data?.title || preview.data?.body ? (
        <div className="flex items-start gap-3 rounded-2xl bg-[var(--secondary-container)] p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-brand-600">
            <IconBell />
          </span>
          <div className="min-w-0 text-[color:var(--on-secondary-container)]">
            <p className="text-xs opacity-80">{t("m.engagement_notif_preview_title")}</p>
            <p className="text-sm font-semibold">{preview.data.title}</p>
            <p className="text-sm">{preview.data.body}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
