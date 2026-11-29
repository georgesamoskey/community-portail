"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useRouter } from "next/navigation";
import { CardSkeletons, EmptyState, IconBell } from "@/components/mobile/material";
import { Notice } from "@/components/mobile/mm-form";
import { Icon, type IconName } from "@/components/mobile/settings";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { bffFetch, BffError } from "@/lib/bff-fetch";
import { useBff } from "@/lib/use-bff";
import { normalizeList, type NotificationRow } from "@/lib/portal-api";
import { formatDateTime } from "@/lib/ui";
import { cx } from "@/lib/cx";

function invitationCodeOf(n: NotificationRow): string | null {
  const direct = n.data?.invitationCode;
  if (direct) return direct;
  const url = n.data?.invitationUrl ?? n.actionUrl ?? "";
  const match = url.match(/\/invite\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function isContributionInvite(n: NotificationRow): boolean {
  return (n.type ?? "").toLowerCase() === "invitation";
}

function tontineIdOf(n: NotificationRow): string | null {
  if ((n.type ?? "").toLowerCase() !== "tontine_invited") return null;
  return n.data?.tontineId ?? null;
}

/** Icône et teinte par famille de notification (`iconAndColorFor`). */
function toneOf(type?: string): { icon: IconName; className: string } {
  const key = type?.toLowerCase() ?? "";
  if (key.includes("message") || key.includes("chat")) return { icon: "mail", className: "bg-[#5b9fd4]/20 text-[#337ab7]" };
  if (key.includes("invitation")) return { icon: "people", className: "bg-[#d4a017]/20 text-[#8a6910]" };
  if (key.includes("payout")) return { icon: "pay", className: "bg-[#d4a017]/20 text-[#a07810]" };
  if (key.includes("cotisation") || key.includes("payment") || key.includes("tontine")) return { icon: "pay", className: "bg-brand-50 text-brand-600" };
  return { icon: "bell", className: "bg-[#0e9aa7]/15 text-mint-700" };
}

function isUnread(n: NotificationRow): boolean {
  if (n.read === true || n.isRead === true || n.readAt) return false;
  return true;
}

export default function NotificationsPage() {
  const { t } = useI18n();
  const router = useRouter();
  const list = useBff<{ items?: NotificationRow[] } | NotificationRow[]>(
    "/notifications?page=1&limit=40",
  );
  const unread = useBff<{ count?: number }>("/notifications/unread/count");
  const [mutating, setMutating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const items = Array.isArray(list.data)
    ? list.data
    : normalizeList<NotificationRow>(list.data, ["items", "notifications", "data"]);

  const count =
    unread.data?.count ?? items.filter((n) => isUnread(n)).length;
  const seenInbox = useRef(false);

  const refreshUnread = unread.refresh;
  useEffect(() => {
    if (seenInbox.current || list.loading || count === 0) return;
    seenInbox.current = true;
    void bffFetch("/notifications/read/all", { method: "PUT" })
      .then(() => refreshUnread())
      .catch(() => {
        seenInbox.current = false;
      });
  }, [count, list.loading, refreshUnread]);

  const refreshAll = useCallback(async () => {
    await Promise.all([list.refresh(), unread.refresh()]);
  }, [list, unread]);

  const acceptInvitation = async (n: NotificationRow) => {
    setMutating(true);
    setErr(null);
    try {
      let code = invitationCodeOf(n);
      if (!code && n.data?.invitationId) {
        const detail = await bffFetch<{ invitationCode?: string }>(
          `/invitations/${n.data.invitationId}`,
        );
        code = detail.invitationCode ?? null;
      }
      if (!code) {
        const mine = await bffFetch<
          | { items?: Array<{ id?: string; invitationCode?: string; contributionId?: string }> }
          | Array<{ id?: string; invitationCode?: string; contributionId?: string }>
        >("/invitations/my-invitations");
        const rows = Array.isArray(mine)
          ? mine
          : (mine.items ?? []);
        const match =
          rows.find((row) => row.id && row.id === n.data?.invitationId) ??
          rows.find(
            (row) =>
              row.contributionId &&
              row.contributionId === n.data?.contributionId,
          ) ??
          (rows.length === 1 ? rows[0] : undefined);
        code = match?.invitationCode ?? null;
      }
      if (!code) {
        setErr(t("invite.notFound"));
        return;
      }
      const me = await bffFetch<{ id?: string }>("/users/me");
      if (!me?.id) {
        setErr(t("invite.needAuth"));
        return;
      }
      await bffFetch(`/invitations/accept/${encodeURIComponent(code)}`, {
        method: "POST",
        body: JSON.stringify({ userId: me.id }),
      });
      await bffFetch(`/notifications/${n.id}/read`, { method: "PUT" });
      await refreshAll();
    } catch (e) {
      setErr(e instanceof BffError ? e.message : t("notifications.fail"));
    } finally {
      setMutating(false);
    }
  };

  const acceptTontine = async (tontineId: string, notificationId: string) => {
    setMutating(true);
    setErr(null);
    try {
      await bffFetch(`/tontines/${tontineId}/members/me/accept`, {
        method: "POST",
      });
      await bffFetch(`/notifications/${notificationId}/read`, { method: "PUT" });
      await refreshAll();
    } catch (e) {
      setErr(e instanceof BffError ? e.message : t("notifications.fail"));
    } finally {
      setMutating(false);
    }
  };

  const markAll = async () => {
    setMutating(true);
    setErr(null);
    try {
      await bffFetch("/notifications/read/all", { method: "PUT" });
      await refreshAll();
    } catch (e) {
      setErr(e instanceof BffError ? e.message : t("notifications.fail"));
    } finally {
      setMutating(false);
    }
  };

  const purgeOld = async () => {
    if (!confirm(t("notifications.purgeConfirm"))) return;
    setMutating(true);
    setErr(null);
    try {
      await bffFetch("/notifications/old", { method: "DELETE" });
      await refreshAll();
    } catch (e) {
      setErr(e instanceof BffError ? e.message : t("notifications.purgeFail"));
    } finally {
      setMutating(false);
    }
  };

  const openNotification = (n: NotificationRow) => {
    if (isUnread(n)) {
      void bffFetch(`/notifications/${n.id}/read`, { method: "PUT" })
        .then(refreshAll)
        .catch(() => undefined);
    }
    const data = n.data ?? {};
    if (data.contributionId) router.push(`/app/contributions/${data.contributionId}`);
    else if (data.tontineId) router.push(`/app/tontines/${data.tontineId}`);
  };

  const barButton = "inline-flex h-12 w-11 items-center justify-center disabled:opacity-40";

  return (
    <div className="mx-auto max-w-2xl space-y-2.5">
      <TopAppBar
        title={t("m.notifications_screen_title")}
        back="/app"
        actions={
          <>
            {count > 0 ? (
              <button type="button" disabled={mutating} aria-label={t("m.notifications_mark_all_read")} onClick={() => void markAll()} className={barButton}>
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="m18 7-1.41-1.41-6.34 6.34 1.41 1.41L18 7zm4.24-1.41L11.66 16.17 7.48 12l-1.41 1.41L11.66 19l12-12-1.42-1.41zM.41 13.41 6 19l1.41-1.41L1.83 12 .41 13.41z" />
                </svg>
              </button>
            ) : null}
            <button type="button" disabled={mutating} aria-label={t("m.parity_a_notif_purge_action")} onClick={() => void purgeOld()} className={barButton}>
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M15 16h4v2h-4zm0-8h7v2h-7zm0 4h6v2h-6zM3 18c0 1.1.9 2 2 2h6c1.1 0 2-.9 2-2V8H3v10zM14 5h-3l-1-1H6L5 5H2v2h12z" />
              </svg>
            </button>
            <Link href="/app/profile/edit#alerts" aria-label={t("m.profile_menu_alerts_prefs_title")} className={barButton}>
              <Icon name="tune" />
            </Link>
          </>
        }
      />

      {err || list.error ? <Notice tone="error">{err ?? list.error}</Notice> : null}

      {list.loading && !items.length ? (
        <CardSkeletons n={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={IconBell}
          title={t("m.notifications_empty")}
          description={t("m.notifications_empty_description")}
          action={
            <button type="button" onClick={() => void refreshAll()} className="min-h-12 px-4 text-sm font-semibold text-brand-500">
              {t("common.refresh")}
            </button>
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {items.map((n) => {
            const unreadRow = isUnread(n);
            const invite = isContributionInvite(n);
            const tontineId = tontineIdOf(n);
            const code = invitationCodeOf(n);
            return (
              <li key={n.id} className={cx("m-card p-3.5", unreadRow && "!bg-brand-50")}>
                <button type="button" onClick={() => openNotification(n)} className="flex w-full items-start gap-3 text-left">
                  <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", toneOf(n.type).className)}>
                    <Icon name={toneOf(n.type).icon} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx("block text-sm text-ink", unreadRow ? "font-bold" : "font-medium")}>
                      {n.title ?? t("notifications.fallback")}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-mute">{n.message ?? n.body}</span>
                    <span className="mt-1 block text-xs text-ink-faint">
                      {n.createdAt ? formatDateTime(n.createdAt) : ""}
                    </span>
                  </span>
                  {unreadRow ? <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-500" /> : null}
                </button>
                {invite || tontineId ? (
                  <div className="mt-2 flex flex-wrap gap-2 pl-[3.25rem]">
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => void (invite ? acceptInvitation(n) : acceptTontine(tontineId!, n.id))}
                      className="min-h-11 rounded-full bg-brand-500 px-4 text-sm font-semibold text-white disabled:opacity-40"
                    >
                      {t(mutating ? "m.parity_a_invitations_accepting" : "m.parity_a_invitations_accept")}
                    </button>
                    <Link
                      href={invite ? (code ? `/invite/${encodeURIComponent(code)}` : "/app/invitations") : `/app/tontines/${tontineId}`}
                      className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-brand-500"
                    >
                      {t("invitations.openInvite")}
                    </Link>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
