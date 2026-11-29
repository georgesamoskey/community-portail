"use client";

/** `TontineDetailScreen` (app Android). */

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useBff } from "@/lib/use-bff";
import { useGuarded, type Outcome } from "@/lib/use-guarded";
import { bffFetch } from "@/lib/bff-fetch";
import { normalizeList } from "@/lib/portal-api";
import { money } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { markChecklist } from "@/lib/retention";
import { useI18n } from "@/lib/i18n/context";
import { memberUserId, pendingPayers, tontinePermissions } from "@/lib/tontine";
import { displayCurrency } from "@/lib/mm-market";
import { useMarketCountry } from "@/lib/use-market-country";
import { memberDisplayName } from "@/lib/member-display";
import { useTrustBatch } from "@/lib/use-trust-batch";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { AscaPanel, type AscaOverview } from "@/components/mobile/asca-panel";
import { TontinePayScreen } from "@/components/mobile/tontine-pay-screen";
import {
  InvitationBanner,
  TontineBadge,
  TontineHeaderCard,
} from "@/components/mobile/tontine";
import {
  DisburseSheet,
  ManageRound,
  OrderSheet,
  PayoutStatusLine,
  Sheet,
  VotesSheet,
  type Payout,
  type RoundPayment,
} from "@/components/mobile/tontine-round";
import { CardSkeletons } from "@/components/mobile/material";
import { MButton } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";
import { LocalDataHint } from "@/components/offline-ui";
import { MemberAvatar } from "@/components/member-avatar";
import { MemberTrustBadge } from "@/components/member-trust-badge";
import { InviteLinkPanel } from "@/components/invite-link-panel";

type Member = {
  id?: string;
  userId?: string;
  role?: string;
  status?: string;
  seatNumber?: number | null;
  paidOnTime?: number;
  missed?: number;
  user?: {
    id?: string;
    firstName?: string;
    lastName?: string;
    fullName?: string;
    avatar?: string | null;
    email?: string;
  };
};

type Round = {
  id?: string;
  index?: number;
  status?: string;
  beneficiaryUserId?: string;
  collectedAmount?: number | string;
  expectedAmount?: number | string;
};

type TontineDetail = {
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
  inviteCode?: string;
  joinCode?: string;
  invitationCode?: string | null;
  creatorId?: string;
  currentRoundIndex?: number | null;
  chatRoomId?: string | null;
  memberships?: Member[];
  members?: Member[];
  rounds?: Round[];
};


type Dialog =
  | "menu"
  | "manage"
  | "vote"
  | "order"
  | "votes"
  | { disburse: number }
  | { round: number };

const DISCUSS =
  "flex min-h-12 flex-1 items-center justify-center rounded-full bg-[var(--secondary-container)] px-3 text-sm font-semibold text-[color:var(--on-secondary-container)]";

function Accordion({
  title,
  action,
  open,
  onToggle,
}: {
  title: string;
  action: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex min-h-12 w-full items-center justify-between gap-3 px-1 text-left"
    >
      <span className="text-base font-semibold text-ink">{title}</span>
      <span className="text-xs font-semibold text-brand-600">{action}</span>
    </button>
  );
}

/** Historique d'un tour : versements et décaissements. */
function RoundHistory({
  tontineId,
  round,
  currency,
  labelFor,
}: {
  tontineId: string;
  round: Round & { index: number };
  currency: string;
  labelFor: (userId?: string | null) => string;
}) {
  const { t } = useI18n();
  const paid = useBff<unknown>(`/tontines/${tontineId}/rounds/${round.index}/contributions`);
  const payouts = useBff<unknown>(round.id ? `/tontine-rounds/${round.id}/payouts` : null);
  const rows = normalizeList<RoundPayment>(paid.data, ["items", "contributions", "data"]);
  const outs = normalizeList<Payout>(payouts.data, ["items", "payouts", "data"]);
  return (
    <>
      {paid.loading ? <p className="text-sm text-ink-mute">{t("common.loading")}</p> : null}
      {paid.error ? <Notice tone="error">{paid.error}</Notice> : null}
      {!paid.loading && !paid.error && rows.length === 0 ? (
        <p className="text-sm text-ink-mute">{t("tontines.noPayouts")}</p>
      ) : null}
      <ul className="divide-y divide-[var(--outline-variant)]">
        {rows.map((p, i) => (
          <li key={p.id ?? i} className="flex justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 truncate text-ink">{labelFor(p.payerUserId ?? p.userId)}</span>
            <span className="shrink-0 text-ink-mute">
              {[p.status, p.method].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
      {outs.map((p, i) => (
        <PayoutStatusLine key={p.id ?? i} payout={p} currency={currency} />
      ))}
    </>
  );
}

export default function TontineDetailPage() {
  const params = useParams();
  const id = String(params.id ?? "");
  const router = useRouter();
  const search = useSearchParams();
  const openPayOnLaunch =
    search.get("openPay") === "1" || search.get("openPay") === "true";
  const { data: session } = useSession();
  const { t } = useI18n();

  const detail = useBff<TontineDetail>(id ? `/tontines/${id}` : null);
  const ton = detail.data;
  const payMarket = useMarketCountry(ton?.country);
  const rounds = useBff<unknown>(id ? `/tontines/${id}/rounds` : null);
  const asca = useBff<AscaOverview>(
    id && ton?.type === "asca" ? `/tontines/${id}/asca` : null,
  );
  const settings = useBff<{ mutedTontines?: string[] }>("/notifications/settings");
  const members = useMemo(
    () =>
      ton?.memberships ??
      ton?.members ??
      normalizeList<Member>(ton, ["memberships", "members"]),
    [ton],
  );
  const roundList = useMemo(() => {
    const list = ton?.rounds?.length
      ? ton.rounds
      : normalizeList<Round>(rounds.data, ["items", "rounds", "data"]);
    return list.map((r, i) => ({ ...r, index: r.index ?? i }));
  }, [ton, rounds.data]);

  const trustByUser = useTrustBatch(members.map((m) => memberUserId(m)));
  const openRound =
    roundList.find((r) => String(r.status).toLowerCase() === "open") ?? null;
  const userId = session?.user?.id ?? "";
  const perms = tontinePermissions(ton ?? {}, members, openRound, userId);

  const openPayments = useBff<unknown>(
    openRound ? `/tontines/${id}/rounds/${openRound.index}/contributions` : null,
  );
  const openPayouts = useBff<unknown>(
    openRound?.id && perms.isMember ? `/tontine-rounds/${openRound.id}/payouts` : null,
  );
  const contributions = normalizeList<RoundPayment>(openPayments.data, ["items", "contributions", "data"]);
  const latestPayout = normalizeList<Payout>(openPayouts.data, ["items", "payouts", "data"])[0];
  const pending =
    openRound && openPayments.data
      ? pendingPayers(members, contributions, openRound.beneficiaryUserId)
      : [];

  const [paying, setPaying] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [showRounds, setShowRounds] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [searchHits, setSearchHits] = useState<
    { id?: string; firstName?: string; lastName?: string; email?: string }[]
  >([]);
  const [inviteUserId, setInviteUserId] = useState("");
  const [portalOrigin, setPortalOrigin] = useState("");

  useEffect(() => {
    setPortalOrigin(window.location.origin);
    markChecklist("opened_tontine");
  }, []);

  // `?openPay=1` (notification, lien) ouvre le paiement du tour en cours.
  useEffect(() => {
    if (openPayOnLaunch && perms.canPay) setPaying(true);
  }, [openPayOnLaunch, perms.canPay]);

  const reload = () => {
    void detail.refresh();
    void rounds.refresh();
    void asca.refresh();
    void openPayments.refresh();
    void openPayouts.refresh();
  };
  const action = useGuarded(reload);
  const searching = useGuarded(() => undefined);

  const labelForUserId = (uid?: string | null) => {
    if (!uid) return t("common.member");
    const member = members.find((m) => memberUserId(m) === uid);
    return memberDisplayName(member ?? { userId: uid }, t("common.member"));
  };

  const post = (path: string, success: string, body?: unknown, method = "POST") =>
    action.run(
      () =>
        bffFetch(`/tontines/${id}${path}`, {
          method,
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      success,
    );

  const open = (next: Dialog) => {
    action.setMessage(null);
    setDialog(next);
  };
  const close = () => !action.busy && setDialog(null);
  const sheetError = action.message?.tone === "error" ? action.message.text : null;

  /**
   * Envoi depuis une feuille : elle reste ouverte sur un refus à corriger, et
   * se ferme sinon (un envoi incertain ne doit pas pouvoir être relancé).
   */
  const fromSheet = async (task: Promise<Outcome>) => {
    const outcome = await task;
    if (outcome === "ok" || outcome === "unknown") setDialog(null);
  };

  const accept = () => void post("/members/me/accept", t("tontines.okAccepted"));
  const leave = async () => {
    setDialog(null);
    const outcome = await post("/members/me", t("tontines.okLeft"), undefined, "DELETE");
    if (outcome === "ok") router.push("/app/tontines");
  };
  const confirmLeave = () => {
    if (window.confirm(`${t("m.tontine_more_leave")} ?`)) void leave();
  };
  const start = () => {
    setDialog(null);
    void post("/start", t("tontines.okStarted"));
  };
  const cancel = () => {
    if (!window.confirm(t("tontines.confirmCancel"))) return;
    setDialog(null);
    void post("/cancel", t("tontines.okCancelled"));
  };
  const attest = (uid: string) => {
    if (!openRound) return;
    const name = labelForUserId(uid);
    if (!window.confirm(t("m.tontine_attest_cash_dialog_message_named", { a: name }))) return;
    void post(`/rounds/${openRound.index}/contributions`, t("tontines.okAttest"), {
      payerUserId: uid,
      method: "cash",
    }).then((o) => o === "ok" && markChecklist("paid_or_cotised"));
  };
  const approve = (payoutId: string) => {
    if (!window.confirm(`${t("m.tontine_payout_approve")} ?`)) return;
    void action.run(
      () => bffFetch(`/payouts/${payoutId}/approve`, { method: "POST", body: "{}" }),
      t("m.tontine_payout_status_approved"),
    );
  };
  const complete = () => {
    if (!openRound || !window.confirm(`${t("m.tontine_more_complete_round")} ?`)) return;
    setDialog(null);
    void post(`/rounds/${openRound.index}/complete`, t("tontines.okClosed"));
  };

  const muted = settings.data?.mutedTontines?.includes(id) ?? false;
  const toggleMute = () => {
    const current = settings.data?.mutedTontines ?? [];
    setDialog(null);
    void action.run(async () => {
      await bffFetch("/notifications/settings", {
        method: "PUT",
        body: JSON.stringify({
          mutedTontines: muted ? current.filter((x) => x !== id) : [...current, id],
        }),
      });
      await settings.refresh();
    }, t("common.success"));
  };

  const searchUsers = () =>
    void searching.run(async () => {
      const data = await bffFetch<unknown>(`/users/search?q=${encodeURIComponent(searchQ)}`);
      setSearchHits(normalizeList(data, ["items", "users", "data", "results"]));
    });
  const invite = () =>
    void post("/members", t("tontines.okInvite"), { userId: inviteUserId }).then((o) => {
      if (o !== "ok") return;
      markChecklist("invited_someone");
      setInviteUserId("");
      setSearchHits([]);
    });

  if (!id) return <Notice tone="error">{t("pots.missingId")}</Notice>;

  if (paying && ton && openRound) {
    return (
      <TontinePayScreen
        tontineId={id}
        round={openRound.index}
        amount={Number(ton.contributionAmount ?? 0)}
        currency={displayCurrency(ton.currency, ton.country)}
        country={payMarket.country || ton.country || ""}
        onClose={(sent) => {
          setPaying(false);
          window.history.replaceState(null, "", window.location.pathname);
          if (sent) reload();
        }}
      />
    );
  }

  const currency = displayCurrency(ton?.currency, ton?.country);
  const country = payMarket.country || ton?.country || "";
  const seated = members
    .filter((m) => ["accepted", "active"].includes((m.status ?? "").toLowerCase()))
    .sort((a, b) => (a.seatNumber ?? 999) - (b.seatNumber ?? 999));
  const seatedIds = seated.map(memberUserId).filter(Boolean);
  const seats = ton?.seats ?? 0;
  const code = ton?.invitationCode ?? ton?.inviteCode ?? ton?.joinCode ?? "";
  const disbursing =
    dialog && typeof dialog === "object" && "disburse" in dialog
      ? roundList.find((r) => r.index === dialog.disburse)
      : undefined;
  const history =
    dialog && typeof dialog === "object" && "round" in dialog
      ? roundList.find((r) => r.index === dialog.round)
      : undefined;

  const menu: [boolean, string, () => void, boolean?][] = [
    [Boolean(settings.data), t(muted ? "m.tontine_notifications_unmute" : "m.tontine_notifications_mute"), toggleMute],
    [perms.canManageRound, t("m.tontine_more_manage_round"), () => open("manage")],
    [perms.canVote, t("m.tontine_more_vote"), () => open("vote")],
    [perms.canAssignOrder, t("m.parity_c_order_menu"), () => open("order")],
    [perms.canSeeVotes, t("m.parity_c_votes_menu"), () => open("votes")],
    [perms.canStart, t("m.tontine_more_start"), start, !perms.rosterComplete],
    [perms.canDisburse && !!openRound, t("m.tontine_more_disburse"), () => open({ disburse: openRound!.index })],
    [perms.canManageRound, t("m.tontine_more_complete_round"), complete],
    [perms.canLeave && !perms.isInvited, t("m.tontine_more_leave"), confirmLeave],
    [perms.canCancel, t("m.tontine_more_cancel"), cancel],
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <LocalDataHint show={detail.fromCache || rounds.fromCache} />
      <TopAppBar
        title={ton?.title ?? ton?.name ?? t("m.tontine_detail_title_fallback")}
        back="/app/tontines"
        actions={
          <>
            <button type="button" onClick={reload} aria-label={t("common.refresh")} className="inline-flex h-12 w-12 items-center justify-center text-xl">
              ↻
            </button>
            {ton ? (
              <button type="button" onClick={() => open("menu")} aria-label={t("nav.more")} aria-haspopup="dialog" className="inline-flex h-12 w-12 items-center justify-center text-2xl">
                ⋮
              </button>
            ) : null}
          </>
        }
      />

      {action.message && dialog === null ? (
        <Notice tone={action.message.tone}>{action.message.text}</Notice>
      ) : null}
      {detail.loading ? <CardSkeletons /> : null}
      {detail.error ? <Notice tone="error">{detail.error}</Notice> : null}

      {ton ? (
        <>
          {perms.isInvited ? (
            <InvitationBanner busy={action.busy} onAccept={accept} onDecline={() => void leave()} />
          ) : null}
          <TontineHeaderCard
            tontine={ton}
            acceptedCount={perms.acceptedCount}
            showCode={!perms.isInvited && (perms.isMember || perms.isAdmin)}
          />

          {perms.canOpenChat || perms.canPay || perms.canInvite ? (
            <div className="flex gap-2">
              {perms.canOpenChat ? (
                <Link href={`/app/chat?room=${ton.chatRoomId}`} onClick={() => markChecklist("joined_chat")} className={DISCUSS}>
                  {t("m.social_action_discuss")}
                </Link>
              ) : null}
              {perms.canPay ? (
                <button type="button" onClick={() => setPaying(true)} className="min-h-12 flex-1 rounded-full bg-brand-500 text-sm font-semibold text-white">
                  {t("m.tontine_action_pay_short")}
                </button>
              ) : null}
              {perms.canInvite ? (
                <button type="button" aria-expanded={showInvite} onClick={() => setShowInvite((v) => !v)} className="min-h-12 flex-1 rounded-full border border-[var(--outline-variant)] bg-surface text-sm font-semibold text-brand-600">
                  {t("common.invite")}
                </button>
              ) : null}
            </div>
          ) : null}

          {perms.canInvite && showInvite ? (
            <section className="m-card space-y-3 p-4">
              <InviteLinkPanel
                hint={t("invite.shareHintTontine")}
                url={portalOrigin && code ? `${portalOrigin}/invite/${code}` : null}
                busy={!portalOrigin}
                shareText={t("invite.shareText", {
                  title: ton.title ?? ton.name ?? t("invite.circle"),
                  url: portalOrigin ? `${portalOrigin}/invite/${code}` : "",
                })}
                otherLabel={t("invite.otherMember")}
              >
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (searchQ.trim()) searchUsers(); }}>
                  <input className="m-input" aria-label={t("tontines.searchMember")} placeholder={t("tontines.searchPlaceholder")} value={searchQ} onChange={(e) => setSearchQ(e.target.value)} />
                  <MButton type="submit" variant="outlined" disabled={!searchQ.trim() || searching.busy}>
                    {t("tontines.searchBtn")}
                  </MButton>
                </form>
                {searching.message ? <Notice tone="error">{searching.message.text}</Notice> : null}
                <ul className="max-h-48 overflow-auto">
                  {searchHits.map((u) => (
                    <li key={u.id}>
                      <button type="button" aria-pressed={inviteUserId === u.id} onClick={() => setInviteUserId(u.id ?? "")} className={cx("min-h-11 w-full rounded-lg px-3 text-left text-sm text-ink", inviteUserId === u.id && "bg-brand-50")}>
                        {`${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email || u.id}
                      </button>
                    </li>
                  ))}
                </ul>
                <label className="block text-xs text-ink-mute">
                  {t("m.tontine_invite_user_id_label")}
                  <input className="m-input mt-1" value={inviteUserId} onChange={(e) => setInviteUserId(e.target.value.trim())} />
                </label>
                <MButton className="w-full" disabled={!inviteUserId || action.busy} onClick={invite}>
                  {t("m.tontine_invite_submit")}
                </MButton>
              </InviteLinkPanel>
            </section>
          ) : null}

          {ton.type === "asca" ? (
            <AscaPanel
              tontineId={id}
              currency={currency}
              country={country}
              active={ton.status?.toLowerCase() === "active"}
              isMember={perms.isMember && !perms.isInvited}
              isAdmin={perms.isAdmin}
              userId={userId}
              memberIds={seatedIds}
              labelFor={labelForUserId}
              overview={asca.data}
              loading={asca.loading}
              error={asca.error}
              onChanged={reload}
            />
          ) : null}

          {perms.isMember && ton.orderStrategy === "vote" && !perms.rosterComplete && ["recruiting", "draft"].includes((ton.status ?? "").toLowerCase()) ? (
            <p className="px-1 text-xs text-ink-mute">
              {t("m.tontine_vote_when_full", { a: perms.acceptedCount, b: seats })}
            </p>
          ) : null}
          {perms.canVote ? (
            <MButton variant="outlined" className="w-full" onClick={() => open("vote")}>
              {t("m.tontine_detail_vote_rotation")}
            </MButton>
          ) : null}

          {pending.length > 0 ? (
            <div className="rounded-2xl bg-[#d4a017]/15 p-3.5 text-[#8a6910] dark:text-[#f0c040]">
              <p className="text-sm font-semibold">
                {t("m.tontine_pending_payers_title", { a: pending.length })}
              </p>
              <p className="text-sm">{pending.map(labelForUserId).join(", ")}</p>
              <p className="text-xs">
                {t("m.tontine_pending_payers_subtitle", { a: money(ton.contributionAmount, currency), b: "" }).trim()}
              </p>
            </div>
          ) : null}

          <section>
            <Accordion
              title={t("m.tontine_detail_members_header", { a: members.length, b: seats })}
              action={t(showMembers ? "m.tontine_members_hide" : "m.tontine_members_show")}
              open={showMembers}
              onToggle={() => setShowMembers((v) => !v)}
            />
            {showMembers ? (
              <ul className="space-y-2">
                {members.map((m, i) => {
                  const uid = memberUserId(m);
                  const name = memberDisplayName(m, t("tontines.memberN", { n: i + 1 }));
                  return (
                    <li key={uid || i} className="m-card flex items-center gap-3 p-3">
                      <MemberAvatar name={name} avatarUrl={m.user?.avatar} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink">
                          {name}
                          {uid ? <MemberTrustBadge signals={trustByUser[uid]} size="xs" /> : null}
                        </p>
                        <p className="text-xs text-ink-mute">
                          {[
                            m.role === "admin" ? "Admin" : null,
                            m.seatNumber ? t("m.tontine_detail_member_seat", { a: m.seatNumber }) : null,
                            m.paidOnTime != null ? t("m.tontine_detail_member_on_time", { a: m.paidOnTime }) : null,
                            m.missed != null ? t("m.tontine_detail_member_missed", { a: m.missed }) : null,
                          ].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <TontineBadge kind="member" value={m.status} />
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>

          <section>
            <Accordion
              title={t("m.tontine_rounds_section", { a: roundList.length })}
              action={t(showRounds ? "m.tontine_rounds_hide" : "m.tontine_rounds_show")}
              open={showRounds}
              onToggle={() => setShowRounds((v) => !v)}
            />
            {!showRounds && openRound ? (
              <p className="px-1 text-xs text-ink-mute">
                {t("m.tontine_rounds_summary_open", {
                  a: openRound.index,
                  b: money(openRound.collectedAmount, currency),
                  c: money(openRound.expectedAmount, currency),
                  d: "",
                }).trim()}
              </p>
            ) : null}
            {showRounds ? (
              roundList.length === 0 ? (
                <p className="px-1 text-sm text-ink-mute">{t("tontines.noRounds")}</p>
              ) : (
                <ul className="space-y-2">
                  {roundList.map((r) => (
                    <li key={r.id ?? r.index} className={cx("m-card p-3", r === openRound && "bg-brand-50")}>
                      <button type="button" onClick={() => open({ round: r.index })} className="flex w-full items-center gap-3 text-left">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-ink">{t("m.tontine_detail_round_index", { a: r.index })}</span>
                          <span className="block truncate text-xs text-ink-mute">
                            {r.beneficiaryUserId ? labelForUserId(r.beneficiaryUserId) : "—"}
                          </span>
                          <span className="block text-xs text-ink-mute">
                            {`${money(r.collectedAmount, currency)} / ${money(r.expectedAmount, currency)}`}
                          </span>
                        </span>
                        <TontineBadge kind="round" value={r.status} />
                      </button>
                      {perms.isAdmin && r !== openRound && Number(r.collectedAmount ?? 0) > 0 ? (
                        <MButton variant="text" onClick={() => open({ disburse: r.index })}>
                          {t("m.tontine_more_disburse")}
                        </MButton>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </section>

          <Sheet open={dialog === "menu"} onClose={close} title={ton.title ?? ton.name ?? ""}>
            <ul>
              {menu.filter(([show]) => show).map(([, label, run, disabled]) => (
                <li key={label}>
                  <button type="button" disabled={disabled || action.busy} onClick={run} className="min-h-12 w-full rounded-lg px-2 text-left text-sm text-ink disabled:opacity-40">
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </Sheet>

          <Sheet open={dialog === "manage" && !!openRound} onClose={close} title={t("m.tontine_manage_round_title")}>
            {sheetError ? <Notice tone="error">{sheetError}</Notice> : null}
            {action.message?.tone === "ok" ? <Notice tone="ok">{action.message.text}</Notice> : null}
            {openRound ? (
              <ManageRound
                collected={Number(openRound.collectedAmount ?? 0)}
                expected={Number(openRound.expectedAmount ?? 0)}
                currency={currency}
                pending={pending}
                payout={latestPayout}
                userId={userId}
                busy={action.busy}
                canDisburse={perms.canDisburse}
                canComplete={perms.canManageRound}
                labelFor={labelForUserId}
                onAttest={attest}
                onApprove={approve}
                onDisburse={() => open({ disburse: openRound.index })}
                onComplete={complete}
              />
            ) : null}
          </Sheet>

          <OrderSheet
            open={dialog === "vote"}
            title={t("m.tontine_detail_vote_rotation")}
            help={t("m.tontine_detail_vote_dialog_help")}
            confirm={t("m.tontine_detail_vote_confirm")}
            initial={seatedIds}
            busy={action.busy}
            error={sheetError}
            labelFor={labelForUserId}
            onClose={close}
            onSubmit={(order) => void fromSheet(post("/votes", t("tontines.okVote"), { order }))}
          />
          <OrderSheet
            open={dialog === "order"}
            title={t("m.parity_c_order_title")}
            help={t("m.parity_c_order_help")}
            confirm={t("m.parity_c_order_save")}
            initial={seatedIds}
            busy={action.busy}
            error={sheetError}
            labelFor={labelForUserId}
            onClose={close}
            onSubmit={(order) => void fromSheet(post("/order", t("tontines.okOrder"), { order }))}
          />
          <VotesSheet tontineId={id} open={dialog === "votes"} labelFor={labelForUserId} onClose={close} />
          <DisburseSheet
            open={!!disbursing}
            amount={Number(disbursing?.collectedAmount ?? 0)}
            currency={currency}
            country={country}
            busy={action.busy}
            error={sheetError}
            onClose={close}
            onSubmit={(body) =>
              disbursing &&
              void fromSheet(post(`/rounds/${disbursing.index}/disburse`, t("tontines.okDisburse"), body))
            }
          />
          <Sheet open={!!history} onClose={close} title={history ? t("m.tontine_detail_round_index", { a: history.index }) : ""}>
            {history ? (
              <RoundHistory tontineId={id} round={history} currency={currency} labelFor={labelForUserId} />
            ) : null}
          </Sheet>
        </>
      ) : null}
    </div>
  );
}
