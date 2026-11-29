"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useBff } from "@/lib/use-bff";
import { useAction } from "@/lib/use-action";
import { bffFetch } from "@/lib/bff-fetch";
import { normalizeList } from "@/lib/portal-api";
import {
  Alert,
  Badge,
  Btn,
  EmptyState,
  Field,
  inputClass,
  money,
  Panel,
  SegmentedTabs,
  statusTone,
} from "@/lib/ui";
import { markChecklist } from "@/lib/retention";
import { useI18n } from "@/lib/i18n/context";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { StatusChip } from "@/components/mobile/material";
import { CotisationScreen } from "@/components/mobile/cotisation-screen";
import {
  ContributionHero,
  ContributionProgress,
  SocialActions,
  StatList,
} from "@/components/mobile/contribution-detail";
import { LiveActivityList, type LiveActivityItem } from "@/components/live-activity-list";
import { LocalDataHint } from "@/components/offline-ui";
import { MemberAvatar } from "@/components/member-avatar";
import { MemberTrustBadge } from "@/components/member-trust-badge";
import { useTrustBatch } from "@/lib/use-trust-batch";
import { memberDisplayName } from "@/lib/member-display";
import { MmPayFields } from "@/components/mm-pay-fields";
import { OperatorLogo } from "@/components/operator-logo";
import { InviteLinkPanel } from "@/components/invite-link-panel";
import { displayCurrency, railSlug } from "@/lib/mm-market";
import { useMarketCountry } from "@/lib/use-market-country";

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
  creator?: { id?: string };
  participants?: Array<{ userId?: string; role?: string }>;
  settings?: {
    allOrNothing?: boolean;
    minCotisation?: number;
    maxCotisation?: number;
  };
  chatRoomId?: string | null;
  createdBy?: string;
  creatorId?: string;
  ownerId?: string;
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

type Payout = {
  id?: string;
  grossAmount?: number;
  netAmount?: number;
  status?: string;
  method?: string;
  reason?: string;
  currency?: string;
  provider?: string;
  destination?: { provider?: string; phone?: string };
};

function ContributionDetailFallback() {
  const { t } = useI18n();
  return <p className="text-sm text-brand-600">{t("common.loading")}</p>;
}

function isStatus(cot: Cotisation, status: string): boolean {
  return cot.status?.toLowerCase() === status;
}

export default function ContributionDetailPage() {
  return (
    <Suspense
      fallback={<ContributionDetailFallback />}
    >
      <ContributionDetailInner />
    </Suspense>
  );
}

function ContributionDetailInner() {
  const { t } = useI18n();
  const params = useParams();
  const search = useSearchParams();
  const id = String(params.id ?? "");
  const highlightCotisation = search.get("cotisation");
  const declareOnLaunch =
    search.get("declare") === "1" || search.get("declare") === "true";
  const { data: session } = useSession();
  const action = useAction();
  const [showInvite, setShowInvite] = useState(false);

  const detail = useBff<Contribution>(id ? `/contributions/${id}` : null);
  const cotisations = useBff<unknown>(
    id ? `/cotisations/contribution/${id}?limit=50` : null,
  );
  const stats = useBff<Record<string, unknown>>(
    id ? `/contributions/${id}/statistics` : null,
  );
  const payouts = useBff<unknown>(
    id ? `/contributions/${id}/payouts` : null,
  );
  const balance = useBff<{ available?: number; balance?: number; currency?: string }>(
    id ? `/contributions/${id}/payouts/balance` : null,
  );
  const payMarket = useMarketCountry(detail.data?.country);
  const myUserId = session?.user?.id;

  const c = detail.data;
  // Comme sur Android : valider et rembourser sont réservés au gestionnaire.
  const isPotAdmin =
    !!myUserId &&
    (c?.creator?.id === myUserId ||
      c?.creatorId === myUserId ||
      !!c?.participants?.some(
        (p) => p.userId === myUserId && p.role?.toLowerCase() === "admin",
      ));
  const cotList = normalizeList<Cotisation>(cotisations.data, [
    "items",
    "cotisations",
    "data",
  ]);
  const payoutList = normalizeList<Payout>(payouts.data, [
    "items",
    "payouts",
    "data",
  ]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteMsg, setInviteMsg] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("mobile_money");
  const [payoutPhone, setPayoutPhone] = useState("");
  const [payoutProvider, setPayoutProvider] = useState("");
  const [payoutReason, setPayoutReason] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editGoal, setEditGoal] = useState("");
  const [inviteLinks, setInviteLinks] = useState<unknown[]>([]);
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
  const [inviteLinkState, setInviteLinkState] = useState<
    "loading" | "ready" | "denied"
  >("loading");
  const [participants, setParticipants] = useState<
    Array<{
      id?: string;
      userId?: string;
      role?: string;
      fullName?: string;
      avatar?: string | null;
    }>
  >([]);
  const trustByUser = useTrustBatch(
    participants.map((p) => p.userId ?? p.id),
  );
  const [roleUserId, setRoleUserId] = useState("");
  const [roleValue, setRoleValue] = useState("member");
  const [extraInsight, setExtraInsight] = useState<{
    hist?: unknown;
    board?: unknown;
    live?: { items?: LiveActivityItem[] } | LiveActivityItem[] | null;
    atts?: unknown;
  } | null>(null);
  const [tab, setTab] = useState<"overview" | "money" | "people" | "more">(
    "money",
  );
  const [declaring, setDeclaring] = useState(declareOnLaunch);

  useEffect(() => {
    if (declareOnLaunch) setDeclaring(true);
    else if (highlightCotisation) setTab("money");
  }, [declareOnLaunch, highlightCotisation]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void (async () => {
      try {
        const data = await bffFetch<{ inviteUrl?: string }>(
          `/invitations/share/contribution/${id}`,
          { method: "POST" },
        );
        if (cancelled) return;
        if (data.inviteUrl) setLastInviteLink(data.inviteUrl);
        setInviteLinkState(data.inviteUrl ? "ready" : "denied");
      } catch {
        if (!cancelled) setInviteLinkState("denied");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const defaultPayoutReason = t("pots.defaultPayout");
  const effectivePayoutReason = payoutReason || defaultPayoutReason;

  const reload = () => {
    void detail.refresh();
    void cotisations.refresh();
    void stats.refresh();
    void payouts.refresh();
    void balance.refresh();
  };

  const lifecycle = (actionName: "activate" | "close" | "reopen" | "archive") =>
    void action.mutate(
      `/contributions/${id}/${actionName}`,
      { method: "POST" },
      { success: t("common.success"), onDone: reload },
    );

  const invite = () =>
    void action.mutate(
      "/invitations",
      {
        method: "POST",
        body: JSON.stringify({
          contributionId: id,
          email: inviteEmail || undefined,
          phone: invitePhone || undefined,
          message: inviteMsg || undefined,
        }),
      },
      {
        success: t("pots.okInvite"),
        onDone: () => {
          markChecklist("invited_someone");
          setInviteEmail("");
          setInvitePhone("");
        },
      },
    );

  const createInviteLink = () =>
    void action.mutate<{ token?: string; id?: string; url?: string }>(
      "/invitations/link",
      {
        method: "POST",
        body: JSON.stringify({ contributionId: id }),
      },
      {
        success: t("pots.okLink"),
        onDone: (r) => {
          markChecklist("invited_someone");
          const token = r?.token ?? r?.id;
          if (token) {
            const url =
              r?.url ??
              `${typeof window !== "undefined" ? window.location.origin : ""}/invite/${token}`;
            setLastInviteLink(url);
          }
          void loadInviteLinks();
        },
      },
    );

  const loadInviteLinks = () =>
    void action.run(async () => {
      const data = await bffFetch<unknown>(
        `/invitations/links/${id}`,
      );
      setInviteLinks(
        normalizeList(data, ["items", "links", "data"]),
      );
      return data;
    });

  const revokeLink = (linkId: string) =>
    void action.mutate(
      `/invitations/links/${linkId}`,
      { method: "DELETE" },
      { success: t("pots.okRevoke"), onDone: () => void loadInviteLinks() },
    );

  const saveEdit = () =>
    void action.mutate(
      `/contributions/${id}`,
      {
        method: "PUT",
        body: JSON.stringify({
          title: editTitle || undefined,
          description: editDesc || undefined,
          financialGoal: editGoal ? Number(editGoal) : undefined,
        }),
      },
      { success: t("pots.okUpdated"), onDone: reload },
    );

  const loadParticipants = () =>
    void action.run(async () => {
      // détail contribution peut déjà contenir participants
      const d = detail.data as Contribution & {
        participants?: Array<{
          id?: string;
          userId?: string;
          role?: string;
          fullName?: string;
        }>;
      };
      if (d?.participants?.length) {
        setParticipants(d.participants);
        return d.participants;
      }
      setParticipants([]);
      return [];
    });

  const removeParticipant = (userId: string) =>
    void action.mutate(
      `/contributions/${id}/participants/${userId}`,
      { method: "DELETE" },
      { success: t("pots.okRemoved"), onDone: reload },
    );

  const changeRole = () =>
    void action.mutate(
      `/contributions/${id}/participants/${roleUserId}/role`,
      { method: "PUT", body: JSON.stringify({ role: roleValue }) },
      { success: t("pots.okRole"), onDone: reload },
    );

  const refundCot = (cotId: string) =>
    void action.mutate(
      `/cotisations/${cotId}/refund`,
      {
        method: "POST",
        body: JSON.stringify({ reason: rejectReason || "Remboursement" }),
      },
      { success: t("pots.okRefundReq"), onDone: reload },
    );

  const markRefunded = (cotId: string) =>
    void action.mutate(
      `/cotisations/${cotId}/mark-refunded`,
      { method: "POST" },
      { success: t("pots.okRefunded"), onDone: reload },
    );

  const refundAll = () => {
    if (!confirm(t("pots.confirmRefundAll"))) return;
    void action.mutate(
      `/cotisations/contributions/${id}/refund-all`,
      {
        method: "POST",
        body: JSON.stringify({ reason: rejectReason || "Remboursement global" }),
      },
      { success: t("pots.okRefunds"), onDone: reload },
    );
  };

  const exportContribution = (format: "csv" | "pdf" | "excel") =>
    void action.run(async () => {
      const { bffApi } = await import("@/lib/bff");
      const res = await fetch(
        bffApi(`/contributions/${id}/export?format=${format}`),
        { credentials: "include" },
      );
      if (!res.ok) throw new Error(`Export ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cagnotte-${id.slice(0, 8)}.${format === "excel" ? "xlsx" : format}`;
      a.click();
      URL.revokeObjectURL(url);
      return true;
    }, { success: t("common.success") });

  const deleteContribution = () => {
    if (!confirm(t("pots.confirmDelete"))) return;
    void action.mutate(
      `/contributions/${id}`,
      { method: "DELETE" },
      {
        success: t("pots.okDeleted"),
        onDone: () => {
          window.location.href = "/app/contributions";
        },
      },
    );
  };

  const markPayoutCompleted = (payoutId: string) =>
    void action.mutate(
      `/payouts/${payoutId}/mark-completed`,
      { method: "POST", body: JSON.stringify({}) },
      { success: t("pots.okPayoutClosed"), onDone: reload },
    );

  const confirmCot = (cotId: string) =>
    void action.mutate(
      `/cotisations/${cotId}/confirm`,
      { method: "POST", body: JSON.stringify({}) },
      { success: t("pots.okConfirmed"), onDone: reload },
    );

  const rejectCot = (cotId: string) =>
    void action.mutate(
      `/cotisations/${cotId}/reject`,
      {
        method: "POST",
        body: JSON.stringify({
          reason: rejectReason || "Rejet portail",
        }),
      },
      { success: t("pots.okRejected"), onDone: reload },
    );

  const deleteCot = (cotId: string) => {
    if (!confirm(t("pots.confirmCancelCot"))) return;
    void action.mutate(
      `/cotisations/${cotId}`,
      { method: "DELETE" },
      { success: t("pots.okCancelled"), onDone: reload },
    );
  };

  const requestPayout = () => {
    const destination =
      payoutMethod === "mobile_money"
        ? { provider: railSlug(payoutProvider), phone: payoutPhone }
        : payoutMethod === "cash"
          ? { handlerName: "Cash", notes: "Remise" }
          : {
              iban: "BI00",
              bankName: "Banque",
              accountHolder: "Bénéficiaire",
            };
    void action.mutate(
      `/contributions/${id}/payouts`,
      {
        method: "POST",
        body: JSON.stringify({
          grossAmount: Number(payoutAmount),
          method: payoutMethod,
          destination,
          reason: effectivePayoutReason,
          currency: displayCurrency(c?.currency, c?.country),
        }),
      },
      { success: t("pots.okPayoutReq"), onDone: reload },
    );
  };

  const payoutAction = (
    payoutId: string,
    kind: "approve" | "reject" | "cancel" | "execute" | "sync",
  ) => {
    const body =
      kind === "reject"
        ? JSON.stringify({ reason: rejectReason || "Rejet" })
        : kind === "approve"
          ? JSON.stringify({ comment: "OK portail" })
          : undefined;
    void action.mutate(
      `/payouts/${payoutId}/${kind}`,
      { method: "POST", body },
      { success: t("common.success"), onDone: reload },
    );
  };

  const joinSelf = () =>
    void action.mutate(
      `/contributions/${id}/participants`,
      { method: "POST", body: JSON.stringify({}) },
      { success: t("pots.okJoined"), onDone: reload },
    );

  if (!id) return <Alert tone="rose">{t("pots.missingId")}</Alert>;

  if (declaring && c) {
    return (
      <CotisationScreen
        contributionId={id}
        pot={c}
        onClose={(sent) => {
          setDeclaring(false);
          // Retire `?declare=1` pour ne pas rouvrir l'écran au retour.
          window.history.replaceState(null, "", window.location.pathname);
          if (sent) {
            setTab("money");
            reload();
          }
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <LocalDataHint show={detail.fromCache || cotisations.fromCache} />
      <TopAppBar
        title={t("m.detail_screen_title")}
        back="/app/contributions"
        actions={
          <button type="button" onClick={reload} aria-label={t("common.refresh")} className="inline-flex h-12 w-12 items-center justify-center">
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" />
            </svg>
          </button>
        }
      />

      {(action.error || action.success) && (
        <Alert tone={action.error ? "rose" : "teal"}>
          {action.error ?? action.success}
        </Alert>
      )}
      {detail.loading && <p className="text-sm text-brand-600">{t("common.loading")}</p>}
      {detail.error && <Alert>{detail.error}</Alert>}

      {c && (
        <>
          <ContributionHero
            title={c.title ?? t("pots.detailFallback")}
            description={c.description}
            status={c.status}
            isPublic={c.isPublic}
          />
          <SocialActions
            chatHref={c.chatRoomId ? `/app/chat?room=${c.chatRoomId}` : null}
            onChat={() => markChecklist("joined_chat")}
            onDonate={
              c.status?.toLowerCase() === "active"
                ? () => setDeclaring(true)
                : null
            }
            onInvite={
              inviteLinkState !== "denied"
                ? () => setShowInvite((v) => !v)
                : null
            }
          />
          <ContributionProgress
            collected={Number(c.totalCollected ?? 0)}
            goal={Number(c.financialGoal ?? 0)}
            currency={displayCurrency(c.currency, c.country)}
            allOrNothing={!!c.settings?.allOrNothing}
            active={c.status?.toLowerCase() === "active"}
            deadline={c.deadline}
            participants={c.participantCount}
            available={balance.data?.available ?? balance.data?.balance}
          />

          {showInvite && inviteLinkState !== "denied" ? (
            <Panel title={t("pots.invitations")}>
              <InviteLinkPanel
                hint={t("invite.shareHintPot")}
                url={lastInviteLink}
                busy={inviteLinkState === "loading"}
                shareText={t("invite.shareText", {
                  title: c?.title ?? t("invite.pot"),
                  url: lastInviteLink ?? "",
                })}
                otherLabel={t("invite.otherEmail")}
              >
                <div className="grid gap-3">
                  <Field label={t("common.email")}>
                    <input
                      className={inputClass}
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                    />
                  </Field>
                  <Field label={t("common.phone")}>
                    <input
                      className={inputClass}
                      value={invitePhone}
                      onChange={(e) => setInvitePhone(e.target.value)}
                    />
                  </Field>
                  <Field label={t("pots.message")}>
                    <input
                      className={inputClass}
                      value={inviteMsg}
                      onChange={(e) => setInviteMsg(e.target.value)}
                    />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Btn
                      disabled={
                        action.busy || (!inviteEmail.trim() && !invitePhone.trim())
                      }
                      onClick={invite}
                    >
                      {t("common.invite")}
                    </Btn>
                    <Btn variant="secondary" onClick={createInviteLink}>
                      {t("pots.createLink")}
                    </Btn>
                    <Btn variant="ghost" onClick={loadInviteLinks}>
                      {t("pots.listLinks")}
                    </Btn>
                    <Link
                      href="/app/invitations"
                      className="rounded-xl border border-brand-200 px-3.5 py-2 text-sm font-semibold text-brand-800"
                    >
                      {t("pots.myInvites")}
                    </Link>
                  </div>
                  {inviteLinks.length > 0 && (
                    <ul className="mt-3 divide-y divide-ink/[0.06] text-sm">
                      {inviteLinks.map((raw, i) => {
                        const link = raw as {
                          id?: string;
                          token?: string;
                          expiresAt?: string;
                        };
                        return (
                          <li
                            key={link.id ?? i}
                            className="flex flex-wrap items-center justify-between gap-2 py-2"
                          >
                            <span className="font-mono text-xs">
                              {(link.token ?? link.id ?? "?").slice(0, 14)}…
                            </span>
                            <div className="flex gap-1">
                              {link.token ? (
                                <Link
                                  href={`/invite/${link.token}`}
                                  className="text-xs font-semibold text-brand-600"
                                >
                                  {t("common.open")}
                                </Link>
                              ) : null}
                              {link.id ? (
                                <Btn
                                  variant="danger"
                                  className="text-xs"
                                  onClick={() => revokeLink(link.id!)}
                                >
                                  {t("pots.revoke")}
                                </Btn>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </InviteLinkPanel>
            </Panel>
          ) : null}

          <div id="pot-sections" className="scroll-mt-20" />
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "money", label: t("pots.tabMoney"), hint: t("pots.tabMoneyHint") },
              { id: "people", label: t("pots.tabPeople"), hint: t("pots.tabPeopleHint") },
              { id: "overview", label: t("pots.tabOverview"), hint: t("pots.tabOverviewHint") },
              { id: "more", label: t("pots.tabMore"), hint: t("pots.tabMoreHint") },
            ]}
          />

          {tab === "overview" && (
            <div className="space-y-4">
          {c?.chatRoomId ? (
            <Panel title="Discussion du cercle">
              <p className="text-sm text-ink-mute">
                Cotisations, paliers, engagements et messages — tout se passe
                dans le fil de discussion.
              </p>
              <Link
                href={`/app/chat?room=${c.chatRoomId}`}
                onClick={() => markChecklist("joined_chat")}
                className="mt-3 inline-flex rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white"
              >
                Ouvrir le chat →
              </Link>
            </Panel>
          ) : null}

          {stats.data && (
            <Panel title={t("m.contribution_more_statistics")}>
              <StatList data={stats.data} />
            </Panel>
          )}

          <Panel title={t("pots.lifecycle")}>
            <div className="flex flex-wrap gap-2">
              <Btn variant="secondary" onClick={() => lifecycle("activate")}>
                {t("pots.activate")}
              </Btn>
              <Btn variant="secondary" onClick={() => lifecycle("close")}>
                {t("pots.close")}
              </Btn>
              <Btn variant="secondary" onClick={() => lifecycle("reopen")}>
                {t("pots.reopen")}
              </Btn>
              <Btn variant="ghost" onClick={() => lifecycle("archive")}>
                {t("pots.archive")}
              </Btn>
              <Btn variant="secondary" onClick={joinSelf}>
                {t("pots.join")}
              </Btn>
            </div>
          </Panel>

          <Panel title={t("pots.editPot")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("common.title")}>
                <input
                  className={inputClass}
                  value={editTitle || c.title || ""}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onFocus={() => {
                    if (!editTitle) setEditTitle(c.title ?? "");
                    if (!editDesc) setEditDesc(c.description ?? "");
                    if (!editGoal && c.financialGoal != null)
                      setEditGoal(String(c.financialGoal));
                  }}
                />
              </Field>
              <Field label={t("pots.goal")}>
                <input
                  className={inputClass}
                  type="number"
                  value={editGoal}
                  onChange={(e) => setEditGoal(e.target.value)}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label={t("common.description")}>
                  <textarea
                    className={inputClass}
                    rows={2}
                    value={editDesc || c.description || ""}
                    onChange={(e) => setEditDesc(e.target.value)}
                  />
                </Field>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn onClick={saveEdit}>{t("common.save")}</Btn>
              <Btn variant="secondary" onClick={() => exportContribution("csv")}>
                {t("pots.exportCsv")}
              </Btn>
              <Btn variant="secondary" onClick={() => exportContribution("pdf")}>
                {t("pots.exportPdf")}
              </Btn>
            </div>
          </Panel>
            </div>
          )}

          {tab === "money" && (
            <div className="space-y-4">
          <Panel title={t("pots.cotisations", { n: cotList.length })}>
            {cotList.length === 0 ? (
              <EmptyState>{t("pots.noCotisations")}</EmptyState>
            ) : (
              <ul className="mt-3 divide-y divide-brand-100">
                {cotList.map((cot) => (
                  <li
                    key={cot.id}
                    className={`flex flex-wrap items-center justify-between gap-2 py-3 ${
                      highlightCotisation === cot.id ? "bg-brand-50/80" : ""
                    }`}
                  >
                    <div>
                      <p className="font-medium text-brand-900">
                        {money(cot.montant ?? cot.amount, displayCurrency(c.currency, c.country))}
                      </p>
                      <p className="text-xs text-brand-600">
                        {cot.paymentMethod?.replace(/_/g, " ") ?? "—"} ·{" "}
                        {cot.date || cot.createdAt
                          ? new Date(cot.date ?? cot.createdAt!).toLocaleString()
                          : ""}
                        {cot.notes ? ` · ${cot.notes}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cot.status ? <StatusChip status={cot.status} /> : null}
                      {cot.id && isPotAdmin && isStatus(cot, "pending") ? (
                        <>
                          <Btn variant="secondary" className="text-xs" onClick={() => confirmCot(cot.id!)}>
                            {t("common.confirm")}
                          </Btn>
                          <Btn variant="ghost" className="text-xs" onClick={() => rejectCot(cot.id!)}>
                            {t("common.reject")}
                          </Btn>
                        </>
                      ) : null}
                      {cot.id && cot.userId === myUserId && isStatus(cot, "pending") ? (
                        <Btn variant="danger" className="text-xs" onClick={() => deleteCot(cot.id!)}>
                          {t("common.cancel")}
                        </Btn>
                      ) : null}
                      {cot.id && isPotAdmin && isStatus(cot, "confirmed") ? (
                        <Btn variant="ghost" className="text-xs" onClick={() => refundCot(cot.id!)}>
                          {t("pots.refund")}
                        </Btn>
                      ) : null}
                      {cot.id && isPotAdmin && isStatus(cot, "refund_pending") ? (
                        <Btn variant="ghost" className="text-xs" onClick={() => markRefunded(cot.id!)}>
                          {t("pots.markedRefunded")}
                        </Btn>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className={isPotAdmin ? "mt-4 flex flex-wrap gap-2 border-t border-ink/[0.06] pt-4" : "hidden"}>
              <Field label={t("pots.rejectReason")}>
                <input
                  className={inputClass}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              </Field>
              <Btn variant="danger" className="self-end" onClick={refundAll}>
                {t("pots.refundAll")}
              </Btn>
            </div>
          </Panel>

            <Panel title={t("pots.requestPayout")} className={isPotAdmin ? undefined : "hidden"}>
              {c.status !== "closed" && c.status !== "archived" ? (
                <p className="mb-3 text-sm text-brand-800">{t("pots.payoutLocked")}</p>
              ) : null}
              <div className="grid gap-3">
                <Field label={t("pots.gross")}>
                  <input
                    className={inputClass}
                    type="number"
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                  />
                </Field>
                <Field label={t("common.method")}>
                  <select
                    className={inputClass}
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value)}
                  >
                    <option value="mobile_money">{t("tontines.mm")}</option>
                    <option value="cash">{t("tontines.cash")}</option>
                    <option value="bank_transfer">{t("tontines.transfer")}</option>
                  </select>
                </Field>
                {payoutMethod === "mobile_money" && (
                  <>
                    <MmPayFields
                      country={payMarket.country || c.country || ""}
                      currency={displayCurrency(c.currency, c.country)}
                      capability="disbursement"
                      provider={payoutProvider}
                      onProvider={setPayoutProvider}
                      phone={payoutPhone}
                      onPhone={setPayoutPhone}
                    />
                  </>
                )}
                <Field label={t("pots.reason")}>
                  <input
                    className={inputClass}
                    value={payoutReason || defaultPayoutReason}
                    onChange={(e) => setPayoutReason(e.target.value)}
                  />
                </Field>
                <Btn
                  disabled={
                    action.busy ||
                    (c.status !== "closed" && c.status !== "archived") ||
                    Number(payoutAmount) <= 0 ||
                    effectivePayoutReason.trim().length < 5
                  }
                  onClick={requestPayout}
                >
                  {t("pots.request")}
                </Btn>
              </div>
            </Panel>

          <Panel title={t("pots.payouts", { n: payoutList.length })}>
            {payoutList.length === 0 ? (
              <EmptyState>{t("pots.noPayouts")}</EmptyState>
            ) : (
              <ul className="divide-y divide-brand-100">
                {payoutList.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div>
                      <p className="font-medium">
                        {money(p.grossAmount, p.currency ?? c.currency)}
                        {p.netAmount != null &&
                          ` ${t("pots.net", { amount: money(p.netAmount, p.currency) })}`}
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-brand-600">
                        {p.method === "mobile_money" ? (
                          <OperatorLogo
                            slug={
                              typeof p.destination?.provider === "string"
                                ? String(p.destination.provider)
                                : p.provider
                            }
                            providerHint={
                              typeof p.destination?.provider === "string"
                                ? String(p.destination.provider)
                                : p.provider
                            }
                            size="sm"
                            showLabel
                            label={
                              typeof p.destination?.provider === "string"
                                ? String(p.destination.provider)
                                : p.provider ?? "MM"
                            }
                          />
                        ) : (
                          <span>{p.method}</span>
                        )}
                        {p.reason ? <span>· {p.reason}</span> : null}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.status ? (
                        <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                      ) : null}
                      {p.id ? (
                        <>
                          <Btn
                            className="text-xs"
                            variant="secondary"
                            onClick={() => payoutAction(p.id!, "approve")}
                          >
                            {t("common.approve")}
                          </Btn>
                          <Btn
                            className="text-xs"
                            variant="ghost"
                            onClick={() => payoutAction(p.id!, "reject")}
                          >
                            {t("common.reject")}
                          </Btn>
                          <Btn
                            className="text-xs"
                            onClick={() => payoutAction(p.id!, "execute")}
                          >
                            {t("pots.execute")}
                          </Btn>
                          <Btn
                            className="text-xs"
                            variant="ghost"
                            onClick={() => payoutAction(p.id!, "sync")}
                          >
                            {t("pots.sync")}
                          </Btn>
                          <Btn
                            className="text-xs"
                            variant="secondary"
                            onClick={() => markPayoutCompleted(p.id!)}
                          >
                            {t("pots.close")}
                          </Btn>
                          <Btn
                            className="text-xs"
                            variant="danger"
                            onClick={() => payoutAction(p.id!, "cancel")}
                          >
                            {t("common.cancel")}
                          </Btn>
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
            </div>
          )}

          {tab === "people" && (
            <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={t("pots.participants")}>
              <div className="flex flex-wrap gap-2">
                <Btn variant="secondary" onClick={loadParticipants}>
                  {t("pots.load")}
                </Btn>
                <Field label={t("pots.userId")}>
                  <input
                    className={inputClass}
                    value={roleUserId}
                    onChange={(e) => setRoleUserId(e.target.value)}
                  />
                </Field>
                <Field label={t("pots.role")}>
                  <select
                    className={inputClass}
                    value={roleValue}
                    onChange={(e) => setRoleValue(e.target.value)}
                  >
                    <option value="member">member</option>
                    <option value="admin">admin</option>
                    <option value="co_admin">co_admin</option>
                  </select>
                </Field>
                <Btn
                  className="self-end"
                  disabled={!roleUserId}
                  onClick={changeRole}
                >
                  {t("pots.changeRole")}
                </Btn>
              </div>
              {participants.length > 0 && (
                <ul className="mt-3 divide-y divide-ink/[0.06]">
                  {participants.map((p, i) => {
                    const uid = p.userId ?? p.id;
                    const name = memberDisplayName(
                      p,
                      t("common.member"),
                    );
                    return (
                      <li
                        key={uid ?? i}
                        className="flex items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <MemberAvatar
                            name={name}
                            avatarUrl={p.avatar}
                            size="sm"
                            trustRing={
                              !!(
                                uid &&
                                (trustByUser[uid]?.currentStreak ||
                                  trustByUser[uid]?.level)
                              )
                            }
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-semibold text-ink">
                                {name}
                              </p>
                              {uid ? (
                                <MemberTrustBadge
                                  signals={trustByUser[uid]}
                                  size="xs"
                                />
                              ) : null}
                            </div>
                            <p className="text-xs text-ink-mute">
                              {p.role ?? "member"}
                            </p>
                          </div>
                        </div>
                        {uid ? (
                          <Btn
                            variant="danger"
                            className="shrink-0 text-xs"
                            onClick={() => removeParticipant(uid)}
                          >
                            {t("pots.remove")}
                          </Btn>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
            </div>
            </div>
          )}

          {tab === "more" && (
            <div className="space-y-4">
          <Panel title={t("pots.danger")}>
            <div className="flex flex-wrap gap-2">
              <Btn variant="danger" onClick={deleteContribution}>
                {t("pots.deletePot")}
              </Btn>
            </div>
          </Panel>
          <Panel title={t("pots.activity")}>
            <div className="flex flex-wrap gap-2">
              <Btn
                variant="secondary"
                onClick={() =>
                  void action.run(async () => {
                    const [hist, board, live, atts] = await Promise.all([
                      bffFetch(`/contributions/${id}/history`).catch(() => null),
                      bffFetch(
                        `/contributions/${id}/leaderboard?limit=10`,
                      ).catch(() => null),
                      bffFetch<{ items?: LiveActivityItem[] }>(
                        `/contributions/${id}/live-activity?limit=20`,
                      ).catch(() => null),
                      bffFetch(
                        `/contributions/${id}/attachments`,
                      ).catch(() => null),
                    ]);
                    setExtraInsight({ hist, board, live, atts });
                    return true;
                  }, { success: t("pots.okLoaded") })
                }
              >
                {t("pots.loadActivity")}
              </Btn>
              <label className="inline-flex cursor-pointer items-center rounded-xl border border-ink/[0.1] bg-surface px-3 py-2 text-sm font-semibold">
                {t("pots.addAttachment")}
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const fd = new FormData();
                    fd.append("file", f);
                    void action.run(async () => {
                      const res = await fetch(
                        (await import("@/lib/bff")).bffApi(
                          `/contributions/${id}/attachments`,
                        ),
                        { method: "POST", credentials: "include", body: fd },
                      );
                      if (!res.ok) throw new Error(`Upload ${res.status}`);
                      return res.json();
                    }, { success: t("pots.okAttachment") });
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {extraInsight?.live ? (
              <div className="mt-4">
                <p className="mb-2 text-xs text-ink-mute">
                  Aperçu (même contenu que les bulles système du chat) —
                  préfère ouvrir la discussion.
                </p>
                <LiveActivityList
                  items={
                    Array.isArray(extraInsight.live)
                      ? extraInsight.live
                      : extraInsight.live.items ?? []
                  }
                  emptyLabel={t("discover.feedEmpty")}
                />
              </div>
            ) : null}
            {extraInsight != null && (extraInsight.hist || extraInsight.board) ? (
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-semibold text-ink-mute">
                  Historique / classements (brut)
                </summary>
                <pre className="mt-2 max-h-40 overflow-auto rounded-xl bg-surface-sunken/50 p-3 text-xs">
                  {JSON.stringify(
                    { hist: extraInsight.hist, board: extraInsight.board },
                    null,
                    2,
                  )}
                </pre>
              </details>
            ) : null}
          </Panel>
            </div>
          )}
        </>
      )}
    </div>
  );
}
