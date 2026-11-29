"use client";

/** Écrans secondaires d'une cagnotte (menu « Plus » de l'app Android). */

import { useState } from "react";
import { bffFetch } from "@/lib/bff-fetch";
import { bffApi } from "@/lib/bff";
import { useBff } from "@/lib/use-bff";
import { useGuarded } from "@/lib/use-guarded";
import { useTrustBatch } from "@/lib/use-trust-batch";
import { useI18n } from "@/lib/i18n/context";
import { normalizeList } from "@/lib/portal-api";
import { memberDisplayName } from "@/lib/member-display";
import { resolveMediaUrl } from "@/lib/media-url";
import { formatDateTime, money } from "@/lib/ui";
import { MemberAvatar } from "@/components/member-avatar";
import { MemberTrustBadge } from "@/components/member-trust-badge";
import { CardSkeletons, EmptyState, IconInbox } from "../material";
import { MButton, buttonClass } from "../form";
import { Notice } from "../mm-form";
import { StatList } from "../contribution-detail";
import { AskSheet, type Ask } from "./reason-sheet";

export type Participant = {
  id?: string;
  userId?: string;
  role?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  avatar?: string | null;
  user?: { id?: string; fullName?: string; firstName?: string; lastName?: string; avatar?: string | null };
};

const ROLES = ["member", "moderator", "admin"];

export function ParticipantsView({
  potId,
  participants,
  isAdmin,
  creatorId,
  onChanged,
}: {
  potId: string;
  participants: Participant[];
  isAdmin: boolean;
  creatorId?: string;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const action = useGuarded(onChanged);
  const [ask, setAsk] = useState<Ask | null>(null);
  const idOf = (p: Participant) => p.userId ?? p.user?.id ?? p.id ?? "";
  const trust = useTrustBatch(participants.map(idOf));

  return (
    <div className="space-y-2">
      {action.message && !ask ? <Notice tone={action.message.tone}>{action.message.text}</Notice> : null}
      <ul className="space-y-2">
        {participants.map((p, i) => {
          const id = idOf(p);
          const name = memberDisplayName(p, t("common.member"));
          const manage = isAdmin && id && id !== creatorId;
          return (
            <li key={id || i} className="m-card space-y-2 p-3">
              <div className="flex items-center gap-3">
                <MemberAvatar name={name} avatarUrl={p.avatar ?? p.user?.avatar} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink">
                    {name}
                    {id ? <MemberTrustBadge signals={trust[id]} size="xs" /> : null}
                  </p>
                  <p className="text-xs text-ink-mute">{p.role ?? "member"}</p>
                </div>
              </div>
              {manage ? (
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label={`${t("pots.role")} ${name}`}
                    className="m-input !min-h-11 !w-auto !py-1.5 !text-sm"
                    value={p.role?.toLowerCase() ?? "member"}
                    disabled={action.busy}
                    onChange={(e) =>
                      void action.run(
                        () => bffFetch(`/contributions/${potId}/participants/${id}/role`, { method: "PUT", body: JSON.stringify({ role: e.target.value }) }),
                        t("pots.okRole"),
                      )
                    }
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  <MButton
                    variant="danger"
                    disabled={action.busy}
                    onClick={() =>
                      setAsk({
                        title: t("m.parity_b_remove_participant_title"),
                        message: t("m.parity_b_remove_participant_message", { a: name }),
                        confirm: t("m.parity_b_remove_participant"),
                        danger: true,
                        run: () => action.run(() => bffFetch(`/contributions/${potId}/participants/${id}`, { method: "DELETE" }), t("pots.okRemoved")),
                      })
                    }
                  >
                    {t("m.parity_b_remove_participant")}
                  </MButton>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <AskSheet ask={ask} busy={action.busy} error={action.message?.tone === "error" ? action.message.text : null} onClose={() => setAsk(null)} />
    </div>
  );
}

export function StatisticsView({ potId, currency }: { potId: string; currency: string }) {
  const { t } = useI18n();
  const stats = useBff<Record<string, unknown>>(`/contributions/${potId}/statistics`);
  const board = useBff<unknown>(`/contributions/${potId}/leaderboard?limit=10`);
  const leaders = normalizeList<{ userId?: string; userName?: string; fullName?: string; total?: number }>(
    board.data,
    ["items", "leaderboard", "data"],
  );
  return (
    <div className="space-y-3">
      {stats.loading ? <CardSkeletons n={1} /> : null}
      {stats.error ? <Notice tone="error">{stats.error}</Notice> : null}
      {stats.data ? (
        <section className="m-card px-4 py-1">
          <StatList data={stats.data} />
        </section>
      ) : null}
      {leaders.length > 0 ? (
        <ol className="space-y-2">
          {leaders.map((row, i) => (
            <li key={row.userId ?? i} className="m-card flex items-center gap-3 p-3 text-sm">
              <span className="w-8 font-bold text-brand-600">#{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-ink">{row.userName ?? row.fullName ?? t("common.member")}</span>
              <span className="font-semibold text-ink">{money(row.total, currency)}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

type Attachment = {
  id?: string;
  url?: string;
  fileName?: string;
  size?: number;
  uploadedById?: string;
  createdAt?: string;
};

export function AttachmentsView({ potId, userId, isAdmin }: { potId: string; userId: string; isAdmin: boolean }) {
  const { t } = useI18n();
  const list = useBff<unknown>(`/contributions/${potId}/attachments`);
  const action = useGuarded(() => void list.refresh());
  const [ask, setAsk] = useState<Ask | null>(null);
  const items = normalizeList<Attachment>(list.data, ["items", "attachments", "data"]);

  const upload = (file: File) => {
    const body = new FormData();
    body.append("file", file);
    void action.run(async () => {
      const res = await fetch(bffApi(`/contributions/${potId}/attachments`), { method: "POST", credentials: "include", body });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    }, t("pots.okAttachment"));
  };

  return (
    <div className="space-y-3">
      {action.message && !ask ? <Notice tone={action.message.tone}>{action.message.text}</Notice> : null}
      <label className={`${buttonClass("filled")} w-full cursor-pointer`}>
        {t("m.contribution_attachments_add")}
        <input type="file" className="sr-only" disabled={action.busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
      </label>
      {list.loading ? <CardSkeletons n={2} /> : null}
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {!list.loading && !list.error && items.length === 0 ? (
        <EmptyState icon={IconInbox} title={t("m.contribution_attachments_empty_title")} description={t("m.contribution_attachments_empty_description")} />
      ) : null}
      <ul className="space-y-2">
        {items.map((a, i) => {
          const href = resolveMediaUrl(a.url);
          return (
            <li key={a.id ?? i} className="m-card flex items-center gap-2 py-2 pl-4 pr-2">
              <a href={href ?? undefined} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-brand-600">{a.fileName ?? a.id}</span>
                <span className="block text-xs text-ink-mute">
                  {[a.size ? `${Math.ceil(a.size / 1024)} KB` : null, a.createdAt ? formatDateTime(a.createdAt) : null].filter(Boolean).join(" · ")}
                </span>
              </a>
              {a.id && (isAdmin || a.uploadedById === userId) ? (
                <MButton
                  variant="danger"
                  disabled={action.busy}
                  onClick={() =>
                    setAsk({
                      title: t("common.delete"),
                      message: a.fileName,
                      confirm: t("common.delete"),
                      danger: true,
                      run: () => action.run(() => bffFetch(`/contributions/${potId}/attachments/${a.id}`, { method: "DELETE" })),
                    })
                  }
                >
                  {t("common.delete")}
                </MButton>
              ) : null}
            </li>
          );
        })}
      </ul>
      <AskSheet ask={ask} busy={action.busy} error={action.message?.tone === "error" ? action.message.text : null} onClose={() => setAsk(null)} />
    </div>
  );
}

type Event = {
  id?: string;
  action?: string;
  type?: string;
  description?: string;
  userName?: string;
  user?: { fullName?: string; firstName?: string; lastName?: string };
  createdAt?: string;
  timestamp?: string;
  date?: string;
};

export function HistoryList({ path, empty }: { path: string; empty: string }) {
  const res = useBff<unknown>(path);
  const events = normalizeList<Event>(res.data, ["items", "history", "events", "data"]);
  return (
    <div className="space-y-2">
      {res.loading ? <CardSkeletons n={2} /> : null}
      {res.error ? <Notice tone="error">{res.error}</Notice> : null}
      {!res.loading && !res.error && events.length === 0 ? <p className="px-1 text-sm text-ink-mute">{empty}</p> : null}
      <ul className="space-y-2">
        {events.map((e, i) => {
          const when = e.createdAt ?? e.timestamp ?? e.date;
          const label = (e.action ?? e.type ?? "").replace(/_/g, " ").toLowerCase();
          const who = e.userName ?? e.user?.fullName ?? `${e.user?.firstName ?? ""} ${e.user?.lastName ?? ""}`.trim();
          return (
            <li key={e.id ?? i} className="m-card p-3">
              <p className="text-sm font-medium text-ink first-letter:uppercase">{e.description ?? label}</p>
              <p className="text-xs text-ink-mute">{[who, when ? formatDateTime(when) : null].filter(Boolean).join(" · ")}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function EditView({
  potId,
  initial,
  onSaved,
}: {
  potId: string;
  initial: { title?: string; description?: string; financialGoal?: number };
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const action = useGuarded(onSaved);
  const [title, setTitle] = useState(initial.title ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [goal, setGoal] = useState(initial.financialGoal != null ? String(initial.financialGoal) : "");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        void action.run(
          () =>
            bffFetch(`/contributions/${potId}`, {
              method: "PUT",
              body: JSON.stringify({
                title: title.trim(),
                description: description.trim() || undefined,
                financialGoal: goal ? Number(goal) : undefined,
              }),
            }),
          t("pots.okUpdated"),
        );
      }}
    >
      {action.message ? <Notice tone={action.message.tone}>{action.message.text}</Notice> : null}
      <label className="block text-sm font-medium text-ink">
        {t("common.title")}
        <input className="m-input mt-1.5" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="block text-sm font-medium text-ink">
        {t("common.description")}
        <textarea className="m-input mt-1.5" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="block text-sm font-medium text-ink">
        {t("pots.goal")}
        <input className="m-input mt-1.5" inputMode="numeric" value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, ""))} />
      </label>
      <MButton type="submit" className="w-full" disabled={action.busy || !title.trim()}>
        {t("common.save")}
      </MButton>
    </form>
  );
}
