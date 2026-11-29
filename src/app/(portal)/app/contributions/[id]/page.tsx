"use client";

/** `ContributionDetailScreen` (app Android). */

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { useBff } from "@/lib/use-bff";
import { useGuarded } from "@/lib/use-guarded";
import { bffFetch } from "@/lib/bff-fetch";
import { bffApi } from "@/lib/bff";
import { normalizeList } from "@/lib/portal-api";
import { money, formatDateTime } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { potPermissions } from "@/lib/pot";
import { markChecklist } from "@/lib/retention";
import { useI18n } from "@/lib/i18n/context";
import { displayCurrency } from "@/lib/mm-market";
import { useMarketCountry } from "@/lib/use-market-country";
import { memberDisplayName } from "@/lib/member-display";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { CardSkeletons, StatusChip } from "@/components/mobile/material";
import { CotisationScreen } from "@/components/mobile/cotisation-screen";
import {
  ContributionHero,
  ContributionProgress,
  SocialActions,
} from "@/components/mobile/contribution-detail";
import { MButton } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";
import { Sheet } from "@/components/mobile/tontine-round";
import { AskSheet, type Ask } from "@/components/mobile/pot/reason-sheet";
import { PayoutsView } from "@/components/mobile/pot/payouts-view";
import {
  AttachmentsView,
  EditView,
  HistoryList,
  ParticipantsView,
  StatisticsView,
  type Participant,
} from "@/components/mobile/pot/views";
import { LiveActivityList, type LiveActivityItem } from "@/components/live-activity-list";
import { LocalDataHint } from "@/components/offline-ui";
import { MemberAvatar } from "@/components/member-avatar";
import { InviteLinkPanel } from "@/components/invite-link-panel";

type Contribution = {
  id?: string;
  title?: string;
  description?: string;
  status?: string;
  financialGoal?: number;
  currency?: string;
  country?: string;
  isPublic?: boolean;
  deadline?: string;
  totalCollected?: number | string;
  participantCount?: number;
  creator?: { id?: string; firstName?: string; lastName?: string; fullName?: string };
  createdAt?: string;
  participants?: Participant[];
  settings?: {
    allOrNothing?: boolean;
    minCotisation?: number;
    maxCotisation?: number;
  };
  chatRoomId?: string | null;
  creatorId?: string;
};

type Cotisation = {
  id?: string;
  montant?: number;
  amount?: number;
  status?: string;
  paymentMethod?: string;
  userId?: string;
  notes?: string;
  createdAt?: string;
  date?: string;
};

const VIEWS = {
  participants: "m.contribution_more_participants",
  statistics: "m.contribution_more_statistics",
  payouts: "m.contribution_more_payouts",
  attachments: "m.contribution_more_attachments",
  history: "m.contribution_more_history",
  edit: "pots.editPot",
} as const;

type View = keyof typeof VIEWS;

const RECENT = 8;

export default function ContributionDetailPage() {
  return (
    <Suspense fallback={<CardSkeletons />}>
      <ContributionDetailInner />
    </Suspense>
  );
}

function ContributionDetailInner() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useParams();
  const search = useSearchParams();
  const id = String(params.id ?? "");
  const highlight = search.get("cotisation");
  const declareOnLaunch =
    search.get("declare") === "1" || search.get("declare") === "true";
  const requested = search.get("view");
  const view = requested && requested in VIEWS ? (requested as View) : null;
  const { data: session } = useSession();
  const userId = session?.user?.id ?? "";

  const detail = useBff<Contribution>(id ? `/contributions/${id}` : null);
  const cotisations = useBff<unknown>(
    id ? `/cotisations/contribution/${id}?limit=50` : null,
  );
  const balance = useBff<{ available?: number; balance?: number }>(
    id ? `/contributions/${id}/payouts/balance` : null,
  );
  const live = useBff<unknown>(
    id ? `/contributions/${id}/live-activity?limit=5` : null,
  );
  const settings = useBff<{ mutedContributions?: string[] }>("/notifications/settings");
  const c = detail.data;
  const payMarket = useMarketCountry(c?.country);
  const perms = potPermissions(c ?? {}, userId);

  const reload = () => {
    void detail.refresh();
    void cotisations.refresh();
    void balance.refresh();
    void live.refresh();
  };
  const action = useGuarded(reload);

  const [declaring, setDeclaring] = useState(declareOnLaunch);
  const [menu, setMenu] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [historyOf, setHistoryOf] = useState<string | null>(null);

  useEffect(() => {
    if (declareOnLaunch) setDeclaring(true);
  }, [declareOnLaunch]);

  const cotList = normalizeList<Cotisation>(cotisations.data, ["items", "cotisations", "data"]);
  // La cotisation visée par un lien reste visible même au-delà des récentes.
  const needAll = !!highlight && cotList.findIndex((x) => x.id === highlight) >= RECENT;
  const shown = showAll || needAll ? cotList : cotList.slice(0, RECENT);
  const participants = c?.participants ?? [];
  const currency = displayCurrency(c?.currency, c?.country);
  const country = payMarket.country || c?.country || "";
  const sheetError = action.message?.tone === "error" ? action.message.text : null;

  const post = (path: string, success: string, body: unknown = {}, method = "POST") =>
    action.run(
      () =>
        bffFetch(path, {
          method,
          body: method === "DELETE" ? undefined : JSON.stringify(body),
        }),
      success,
    );

  const confirm = (next: Ask) => {
    setMenu(false);
    action.setMessage(null);
    setAsk(next);
  };
  const go = (next: View) => {
    setMenu(false);
    router.push(`/app/contributions/${id}?view=${next}`);
  };

  const exportFile = (format: "pdf" | "csv") => {
    setMenu(false);
    void action.run(async () => {
      const res = await fetch(bffApi(`/contributions/${id}/export?format=${format}`), { credentials: "include" });
      if (!res.ok) throw new Error(`Export ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `cagnotte-${id.slice(0, 8)}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
  };

  const muted = settings.data?.mutedContributions?.includes(id) ?? false;
  const toggleMute = () => {
    const current = settings.data?.mutedContributions ?? [];
    setMenu(false);
    void action.run(async () => {
      await bffFetch("/notifications/settings", {
        method: "PUT",
        body: JSON.stringify({
          mutedContributions: muted ? current.filter((x) => x !== id) : [...current, id],
        }),
      });
      await settings.refresh();
    }, t("common.success"));
  };

  if (!id) return <Notice tone="error">{t("pots.missingId")}</Notice>;

  if (declaring && c) {
    return (
      <CotisationScreen
        contributionId={id}
        pot={c}
        onClose={(sent) => {
          setDeclaring(false);
          // Retire `?declare=1` pour ne pas rouvrir l'écran au retour.
          window.history.replaceState(null, "", window.location.pathname);
          if (sent) reload();
        }}
      />
    );
  }

  if (view) {
    const body: Record<View, () => ReactNode> = {
      participants: () => (
        <ParticipantsView potId={id} participants={participants} isAdmin={perms.isCreator} creatorId={c?.creator?.id ?? c?.creatorId} onChanged={reload} />
      ),
      statistics: () => <StatisticsView potId={id} currency={currency} />,
      payouts: () => (
        <PayoutsView potId={id} currency={currency} country={country} userId={userId} isAdmin={perms.managesPayouts} isCreator={perms.isCreator} canRequest={perms.canRequestPayout} onChanged={reload} />
      ),
      attachments: () => <AttachmentsView potId={id} userId={userId} isAdmin={perms.isCreator} />,
      history: () => <HistoryList path={`/contributions/${id}/history`} empty={t("m.contribution_history_empty")} />,
      edit: () => (c && perms.canEdit ? <EditView potId={id} initial={c} onSaved={reload} /> : null),
    };
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <TopAppBar title={t(VIEWS[view])} back={`/app/contributions/${id}`} />
        {detail.loading ? <CardSkeletons /> : null}
        {detail.error ? <Notice tone="error">{detail.error}</Notice> : null}
        {c ? body[view]() : null}
      </div>
    );
  }

  const menuItems: [boolean, string, () => void, boolean?][] = [
    [perms.isMember && !!settings.data, t(muted ? "m.contribution_notifications_unmute" : "m.contribution_notifications_mute"), toggleMute],
    [true, t("m.contribution_more_participants"), () => go("participants")],
    [perms.isMember, t("m.contribution_more_statistics"), () => go("statistics")],
    [perms.isMember && perms.canSocial, t("m.contribution_more_invite"), () => { setMenu(false); setShowInvite(true); }],
    [perms.isMember, t("m.contribution_more_attachments"), () => go("attachments")],
    [perms.managesPayouts, t("m.contribution_more_payouts"), () => go("payouts")],
    [perms.isCreator, t("m.contribution_more_export"), () => exportFile("pdf")],
    [perms.isCreator, t("m.contribution_more_export_csv"), () => exportFile("csv")],
    [perms.isCreator, t("m.contribution_more_history"), () => go("history")],
    [perms.canActivate, t("m.contribution_more_activate"), () => { setMenu(false); void post(`/contributions/${id}/activate`, t("common.success")); }],
    [perms.canArchive, t("m.contribution_more_archive"), () => confirm({ title: t("m.contribution_more_archive"), confirm: t("m.contribution_more_archive"), run: () => post(`/contributions/${id}/archive`, t("common.success")) })],
    [perms.canClose, t("m.contribution_more_close"), () => confirm({ title: t("m.detail_close_dialog_title"), message: t("m.detail_close_dialog_message"), confirm: t("m.contribution_more_close"), run: () => post(`/contributions/${id}/close`, t("common.success")) })],
    [perms.canReopen, t("m.parity_b_reopen"), () => confirm({ title: t("m.parity_b_reopen_title"), message: t("m.parity_b_reopen_message"), confirm: t("m.parity_b_reopen"), run: () => post(`/contributions/${id}/reopen`, t("common.success")) })],
    [perms.canDelete, t("m.parity_b_delete_pot"), () => confirm({ title: t("m.parity_b_delete_pot_title"), message: t("m.parity_b_delete_pot_message"), confirm: t("m.parity_b_delete_pot"), danger: true, run: async () => {
      const outcome = await post(`/contributions/${id}`, t("pots.okDeleted"), {}, "DELETE");
      if (outcome === "ok") router.replace("/app/contributions");
      return outcome;
    } }), true],
  ];

  const liveItems = normalizeList<LiveActivityItem>(live.data, ["items", "data"]).slice(0, 5);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <LocalDataHint show={detail.fromCache || cotisations.fromCache} />
      <TopAppBar
        title={t("m.detail_screen_title")}
        back="/app/contributions"
        actions={
          <>
            {perms.canEdit ? (
              <Link href={`/app/contributions/${id}?view=edit`} aria-label={t("pots.editPot")} className="inline-flex h-12 w-12 items-center justify-center text-xl">✎</Link>
            ) : null}
            <button type="button" onClick={reload} aria-label={t("common.refresh")} className="inline-flex h-12 w-12 items-center justify-center text-xl">↻</button>
          </>
        }
      />

      {action.message && !ask ? <Notice tone={action.message.tone}>{action.message.text}</Notice> : null}
      {detail.loading ? <CardSkeletons /> : null}
      {detail.error ? <Notice tone="error">{detail.error}</Notice> : null}

      {c ? (
        <>
          <ContributionHero title={c.title ?? t("pots.detailFallback")} description={c.description} status={c.status} isPublic={c.isPublic} />

          {liveItems.length > 0 ? (
            <section>
              <h2 className="px-1 pb-1 text-sm font-semibold text-ink">{t("m.live_activity_title")}</h2>
              <LiveActivityList items={liveItems} emptyLabel="" />
            </section>
          ) : null}

          {!perms.isMember ? (
            <section className="m-card space-y-2 p-4">
              <p className="text-sm text-ink-mute">{t(perms.canJoin ? "m.contribution_join_hint" : "m.contribution_members_only_hint")}</p>
              {perms.canJoin ? (
                <MButton className="w-full" disabled={action.busy} onClick={() => void post(`/contributions/${id}/participants`, t("pots.okJoined"))}>
                  {t("m.contribution_join")}
                </MButton>
              ) : null}
            </section>
          ) : (
            <SocialActions
              chatHref={c.chatRoomId && perms.canSocial ? `/app/chat?room=${c.chatRoomId}` : null}
              onChat={() => markChecklist("joined_chat")}
              onDonate={perms.canDonate ? () => setDeclaring(true) : null}
              onInvite={perms.canSocial ? () => setShowInvite((v) => !v) : null}
            />
          )}

          {showInvite ? <InvitePanel potId={id} title={c.title} /> : null}

          <ContributionProgress
            collected={Number(c.totalCollected ?? 0)}
            goal={Number(c.financialGoal ?? 0)}
            currency={currency}
            allOrNothing={!!c.settings?.allOrNothing}
            active={c.status?.toLowerCase() === "active"}
            deadline={c.deadline}
            participants={c.participantCount}
            available={perms.managesPayouts ? (balance.data?.available ?? balance.data?.balance) : undefined}
          />
          {perms.managesPayouts && Number(c.totalCollected ?? 0) > 0 ? (
            <MButton variant="outlined" className="w-full" onClick={() => go("payouts")}>
              {t("m.contribution_more_payouts")}
            </MButton>
          ) : null}

          <section className="m-card space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">{t("m.detail_cotisations_section")}</h2>
              {perms.isMember && perms.canDonate ? (
                <MButton variant="text" onClick={() => setDeclaring(true)}>{t("m.declare_cotisation")}</MButton>
              ) : null}
            </div>
            {cotisations.loading ? <CardSkeletons n={1} /> : null}
            {cotisations.error ? <Notice tone="error">{cotisations.error}</Notice> : null}
            {!cotisations.loading && !cotisations.error && cotList.length === 0 ? (
              <p className="text-xs text-ink-mute">{t("m.detail_cotisations_empty")}</p>
            ) : null}
            <ul className="divide-y divide-[var(--outline-variant)]">
              {shown.map((cot, i) => {
                const status = cot.status?.toLowerCase() ?? "";
                const value = money(cot.montant ?? cot.amount, currency);
                const when = cot.date ?? cot.createdAt;
                const path = `/cotisations/${cot.id}`;
                const reasonField = { label: t("m.cotisation_refund_reason_label"), min: 3 };
                return (
                  <li key={cot.id ?? i} className={cx("py-2", highlight === cot.id && "rounded-lg bg-brand-50 px-2")}>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-ink">{value}</p>
                        <p className="text-xs text-ink-mute">{[when ? formatDateTime(when) : null, cot.notes].filter(Boolean).join(" · ")}</p>
                      </div>
                      {cot.status ? <StatusChip status={cot.status} /> : null}
                    </div>
                    {cot.id ? (
                      <div className="flex flex-wrap justify-end">
                        {perms.isCreator && status === "pending" ? (
                          <MButton variant="danger" disabled={action.busy} onClick={() => confirm({ title: t("m.cotisation_reject_dialog_title"), message: t("m.cotisation_reject_dialog_message", { a: value }), reason: { label: t("pots.rejectReason"), min: 3 }, confirm: t("m.cotisation_action_reject"), danger: true, run: (reason) => post(`${path}/reject`, t("pots.okRejected"), { reason }) })}>
                            {t("m.cotisation_action_reject")}
                          </MButton>
                        ) : null}
                        {perms.canConfirm && status === "pending" ? (
                          <MButton variant="text" disabled={action.busy} onClick={() => confirm({ title: t("m.cotisation_confirm_dialog_title"), message: t("m.cotisation_confirm_dialog_message", { a: value }), confirm: t("m.cotisation_action_confirm"), run: () => post(`${path}/confirm`, t("pots.okConfirmed")) })}>
                            {t("m.cotisation_action_confirm")}
                          </MButton>
                        ) : null}
                        {perms.isCreator && status === "confirmed" ? (
                          <MButton variant="text" disabled={action.busy} onClick={() => confirm({ title: t("m.cotisation_refund_dialog_title"), message: t("m.cotisation_refund_dialog_message", { a: value }), reason: reasonField, confirm: t("m.cotisation_action_refund"), danger: true, run: (reason) => post(`${path}/refund`, t("pots.okRefundReq"), { reason }) })}>
                            {t("m.cotisation_action_refund")}
                          </MButton>
                        ) : null}
                        {perms.isCreator && status === "refund_pending" ? (
                          <MButton variant="text" disabled={action.busy} onClick={() => confirm({ title: t("m.cotisation_mark_refunded_dialog_title"), message: t("m.cotisation_mark_refunded_dialog_message", { a: value }), confirm: t("m.cotisation_action_mark_refunded"), run: () => post(`${path}/mark-refunded`, t("pots.okRefunded")) })}>
                            {t("m.cotisation_action_mark_refunded")}
                          </MButton>
                        ) : null}
                        {cot.userId === userId && status === "pending" ? (
                          <MButton variant="danger" disabled={action.busy} onClick={() => confirm({ title: t("m.parity_b_cotisation_cancel_title"), message: t("m.parity_b_cotisation_cancel_message", { a: value }), confirm: t("m.parity_b_cotisation_cancel"), danger: true, run: () => post(path, t("pots.okCancelled"), {}, "DELETE") })}>
                            {t("m.parity_b_cotisation_cancel")}
                          </MButton>
                        ) : null}
                        {perms.isMember ? (
                          <MButton variant="text" onClick={() => setHistoryOf(cot.id!)}>{t("m.cotisation_action_history")}</MButton>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {!showAll && !needAll && cotList.length > RECENT ? (
              <MButton variant="text" className="w-full" onClick={() => setShowAll(true)}>{t("common.seeAll")}</MButton>
            ) : null}
          </section>

          {participants.length > 0 ? (
            <Link href={`/app/contributions/${id}?view=participants`} className="m-card native-pressable flex items-center gap-3 p-3">
              <span className="flex -space-x-2">
                {participants.slice(0, 5).map((p, i) => (
                  <MemberAvatar key={p.userId ?? p.id ?? i} name={memberDisplayName(p, t("common.member"))} avatarUrl={p.avatar ?? p.user?.avatar} size="sm" />
                ))}
              </span>
              <span className="min-w-0 flex-1 text-sm text-ink">
                {t(participants.length === 1 ? "m.participants_count_plural_one" : "m.participants_count_plural_other", { a: participants.length })}
              </span>
              <span className="text-xs font-semibold text-brand-600">{t("common.seeAll")}</span>
            </Link>
          ) : null}

          <MButton variant="outlined" className="w-full" onClick={() => setMenu(true)}>
            ⋮ {t("m.contribution_action_more")}
          </MButton>

          <Sheet open={menu} onClose={() => setMenu(false)} title={t("m.contribution_action_more")}>
            <ul>
              {menuItems.filter(([visible]) => visible).map(([, label, run, danger]) => (
                <li key={label}>
                  <button type="button" onClick={run} disabled={action.busy} className={cx("min-h-12 w-full rounded-lg px-2 text-left text-sm disabled:opacity-40", danger ? "text-[#a32d21] dark:text-[#ff9d9a]" : "text-ink")}>
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </Sheet>
          <Sheet open={!!historyOf} onClose={() => setHistoryOf(null)} title={t("m.cotisation_history_title")}>
            {historyOf ? <HistoryList path={`/cotisations/${historyOf}/history`} empty={t("m.cotisation_history_empty")} /> : null}
          </Sheet>
          <AskSheet ask={ask} busy={action.busy} error={sheetError} onClose={() => setAsk(null)} />
        </>
      ) : null}
    </div>
  );
}

/** Lien d'invitation et envoi nominatif. */
function InvitePanel({ potId, title }: { potId: string; title?: string }) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "denied">("loading");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const action = useGuarded(() => undefined);

  useEffect(() => {
    let cancelled = false;
    void bffFetch<{ inviteUrl?: string }>(`/invitations/share/contribution/${potId}`, { method: "POST" })
      .then((data) => {
        if (cancelled) return;
        setUrl(data.inviteUrl ?? null);
        setState(data.inviteUrl ? "ready" : "denied");
      })
      .catch(() => !cancelled && setState("denied"));
    return () => {
      cancelled = true;
    };
  }, [potId]);

  const send = async () => {
    const outcome = await action.run(
      () =>
        bffFetch("/invitations", {
          method: "POST",
          body: JSON.stringify({
            contributionId: potId,
            email: email.trim() || undefined,
            phone: phone.trim() || undefined,
            message: message.trim() || undefined,
          }),
        }),
      t("pots.okInvite"),
    );
    if (outcome !== "ok") return;
    markChecklist("invited_someone");
    setEmail("");
    setPhone("");
  };

  return (
    <section className="m-card space-y-3 p-4">
      {state === "denied" ? null : (
        <InviteLinkPanel
          hint={t("invite.shareHintPot")}
          url={url}
          busy={state === "loading"}
          shareText={t("invite.shareText", { title: title ?? t("invite.pot"), url: url ?? "" })}
          otherLabel={t("invite.otherEmail")}
        />
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (email.trim() || phone.trim()) void send();
        }}
      >
        <input className="m-input" type="email" aria-label={t("common.email")} placeholder={t("common.email")} value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="m-input" type="tel" aria-label={t("common.phone")} placeholder={t("common.phone")} value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input className="m-input" aria-label={t("pots.message")} placeholder={t("pots.message")} value={message} onChange={(e) => setMessage(e.target.value)} />
        {action.message ? <Notice tone={action.message.tone}>{action.message.text}</Notice> : null}
        <MButton type="submit" className="w-full" disabled={action.busy || (!email.trim() && !phone.trim())}>
          {t("common.invite")}
        </MButton>
        <Link href="/app/invitations" className="block text-center text-xs font-semibold text-brand-600">
          {t("pots.myInvites")}
        </Link>
      </form>
    </section>
  );
}
