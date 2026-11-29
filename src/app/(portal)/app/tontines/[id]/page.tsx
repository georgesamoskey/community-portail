"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useBff } from "@/lib/use-bff";
import { useAction } from "@/lib/use-action";
import { normalizeList } from "@/lib/portal-api";
import {
  Alert,
  Badge,
  Btn,
  EmptyState,
  Field,
  inputClass,
  money,
  PageHeader,
  Panel,
  SegmentedTabs,
  statusTone,
} from "@/lib/ui";
import { markChecklist } from "@/lib/retention";
import { useI18n } from "@/lib/i18n/context";
import { memberUserId, tontinePermissions } from "@/lib/tontine";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { TontinePayScreen } from "@/components/mobile/tontine-pay-screen";
import {
  InvitationBanner,
  TontineBadge,
  TontineHeaderCard,
} from "@/components/mobile/tontine";
import { LocalDataHint } from "@/components/offline-ui";
import { MemberAvatar } from "@/components/member-avatar";
import { MemberTrustBadge } from "@/components/member-trust-badge";
import { useTrustBatch } from "@/lib/use-trust-batch";
import { memberDisplayName } from "@/lib/member-display";
import { MmPayFields } from "@/components/mm-pay-fields";
import { OperatorPicker } from "@/components/operator-picker";
import { InviteLinkPanel } from "@/components/invite-link-panel";
import {
  marketDial,
  providerOptionKey,
  providersPath,
  railSlug,
  retargetPhone,
  type MmProvider,
} from "@/lib/mm-market";
import { displayCurrency } from "@/lib/mm-market";
import { useMarketCountry } from "@/lib/use-market-country";

type Member = {
  id?: string;
  userId?: string;
  role?: string;
  status?: string;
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
  seatOrder?: string[];
  order?: string[];
};

type AscaLoan = {
  id?: string;
  status?: string;
  principal?: number;
  amountOwed?: number;
  penaltyAccrued?: number;
  borrowerUserId?: string;
  payoutId?: string | null;
};

type AscaOverview = {
  fundTotal?: number;
  fundAvailable?: number;
  socialFundTotal?: number;
  totalShares?: number;
  currency?: string;
  loans?: AscaLoan[];
  accounts?: Array<{
    id?: string;
    userId?: string;
    balance?: number;
    shares?: number;
  }>;
  settings?: { allowWelfare?: boolean };
};

export default function TontineDetailPage() {
  const params = useParams();
  const id = String(params.id ?? "");
  const router = useRouter();
  const search = useSearchParams();
  const openPayOnLaunch =
    search.get("openPay") === "1" || search.get("openPay") === "true";
  const { data: session } = useSession();
  const canPay = Boolean(session?.user);
  const action = useAction();
  const { t } = useI18n();

  const detail = useBff<TontineDetail>(id ? `/tontines/${id}` : null);
  const payMarket = useMarketCountry(detail.data?.country);
  const rounds = useBff<unknown>(id ? `/tontines/${id}/rounds` : null);
  const disburseProviders = useBff<unknown>(
    canPay && payMarket.country
      ? providersPath(payMarket.country, "disbursement")
      : null,
  );

  const ton = detail.data;
  const asca = useBff<AscaOverview>(
    id && ton?.type === "asca" ? `/tontines/${id}/asca` : null,
  );
  const members = useMemo(
    () =>
      ton?.memberships ??
      ton?.members ??
      normalizeList<Member>(ton, ["memberships", "members"]),
    [ton],
  );

  const seatTaken = members.filter((m) =>
    ["invited", "accepted", "active"].includes((m.status ?? "").toLowerCase()),
  ).length;
  const seatAccepted = members.filter((m) =>
    ["accepted", "active"].includes((m.status ?? "").toLowerCase()),
  ).length;
  const seatLimit = ton?.seats ?? 0;
  const seatsFull = seatLimit > 0 && seatTaken >= seatLimit;
  const rosterReady =
    seatLimit > 0 &&
    seatAccepted === seatLimit &&
    (ton?.status === "recruiting" || ton?.status === "draft");

  const trustByUser = useTrustBatch(
    members.map((m) => m.userId ?? m.user?.id ?? m.id),
  );

  const memberNameByUserId = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      const uid = m.userId ?? m.user?.id ?? m.id;
      if (uid) map.set(uid, m);
    }
    return map;
  }, [members]);

  const labelForUserId = (userId?: string | null) => {
    if (!userId) return t("common.member");
    const m = memberNameByUserId.get(userId);
    return memberDisplayName(m ?? { userId }, t("common.member"));
  };
  const roundList = useMemo(() => {
    if (ton?.rounds?.length) return ton.rounds;
    return normalizeList<Round>(rounds.data, ["items", "rounds", "data"]);
  }, [ton, rounds.data]);

  const disburseProviderList = useMemo(
    () =>
      normalizeList<MmProvider>(
        disburseProviders.data,
        ["items", "providers", "data"],
      ),
    [disburseProviders.data],
  );

  const [inviteUserId, setInviteUserId] = useState("");
  const [portalOrigin, setPortalOrigin] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [searchHits, setSearchHits] = useState<
    Array<{ id?: string; firstName?: string; lastName?: string; email?: string }>
  >([]);
  const [paying, setPaying] = useState(false);
  const [payerUserId, setPayerUserId] = useState("");
  const [disburseRound, setDisburseRound] = useState<number | null>(null);
  const [disburseAscaLoanId, setDisburseAscaLoanId] = useState<string | null>(
    null,
  );
  const [repayAscaLoanId, setRepayAscaLoanId] = useState<string | null>(null);
  const [repayAscaAmount, setRepayAscaAmount] = useState("");
  const [disburseMethod, setDisburseMethod] = useState("mobile_money");
  const [disbursePhone, setDisbursePhone] = useState("");
  const [disburseProvider, setDisburseProvider] = useState("");
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [voteOrder, setVoteOrder] = useState<string[]>([]);
  const [votesData, setVotesData] = useState<unknown>(null);
  const [roundIndexView, setRoundIndexView] = useState<number | null>(null);
  const [roundPayments, setRoundPayments] = useState<unknown[]>([]);
  const [roundPayouts, setRoundPayouts] = useState<unknown[]>([]);
  const [loanAmount, setLoanAmount] = useState("");
  const [loanPurpose, setLoanPurpose] = useState("");
  const [tab, setTab] = useState<"overview" | "rounds" | "people" | "setup">("rounds");
  const [ascaDepositAmount, setAscaDepositAmount] = useState("");
  const [ascaDepositMode, setAscaDepositMode] = useState<"cash" | "mm">("cash");
  const [ascaDepositPhone, setAscaDepositPhone] = useState("");
  const [ascaDepositProvider, setAscaDepositProvider] = useState("");
  const [ascaOpenNext, setAscaOpenNext] = useState(true);
  const [ascaCloseMm, setAscaCloseMm] = useState(false);
  const [shareOutDest, setShareOutDest] = useState<
    Record<string, { provider: string; phone: string }>
  >({});
  const [welfareUserId, setWelfareUserId] = useState("");
  const [welfareAmount, setWelfareAmount] = useState("");
  const [welfareNote, setWelfareNote] = useState("");
  const dial = payMarket.country ? marketDial(payMarket.country) : "";

  useEffect(() => {
    setPortalOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    const keys = disburseProviderList.map(providerOptionKey).filter(Boolean);
    if (keys.length && !keys.includes(disburseProvider)) {
      setDisburseProvider(keys[0]);
    }
  }, [disburseProviderList, disburseProvider]);

  useEffect(() => {
    if (!dial) return;
    setDisbursePhone((value) => retargetPhone(value, dial));
    setAscaDepositPhone((value) => retargetPhone(value, dial));
  }, [dial]);

  useEffect(() => {
    markChecklist("opened_tontine");
  }, []);

  const openRound =
    roundList.find((r) => String(r.status).toLowerCase() === "open") ?? null;
  const userId = session?.user?.id ?? "";
  const perms = tontinePermissions(ton ?? {}, members, openRound, userId);

  // `?openPay=1` (notification, lien) ouvre le paiement du tour en cours.
  useEffect(() => {
    if (openPayOnLaunch && perms.canPay) setPaying(true);
  }, [openPayOnLaunch, perms.canPay]);

  const reload = () => {
    void detail.refresh();
    void rounds.refresh();
    void asca.refresh();
  };

  const memberUserIds = useMemo(
    () =>
      members
        .map((m) => m.userId ?? m.user?.id)
        .filter((x): x is string => !!x),
    [members],
  );

  const ensureOrderSeed = () => {
    const seeded = ton?.seatOrder ?? ton?.order ?? memberUserIds;
    setOrderIds([...seeded]);
    setVoteOrder([...seeded]);
  };

  const saveOrder = () =>
    void action.mutate(
      `/tontines/${id}/order`,
      { method: "POST", body: JSON.stringify({ order: orderIds }) },
      { success: t("tontines.okOrder"), onDone: reload },
    );

  const submitVote = () =>
    void action.mutate(
      `/tontines/${id}/votes`,
      { method: "POST", body: JSON.stringify({ order: voteOrder }) },
      { success: t("tontines.okVote") },
    );

  const loadVotes = () =>
    void action.run(async () => {
      const data = await import("@/lib/bff-fetch").then(({ bffFetch }) =>
        bffFetch(`/tontines/${id}/votes`),
      );
      setVotesData(data);
      return data;
    }, { success: t("tontines.okVotes") });

  const loadRoundPayments = (index: number) =>
    void action.run(async () => {
      const data = await import("@/lib/bff-fetch").then(({ bffFetch }) =>
        bffFetch<unknown>(
          `/tontines/${id}/rounds/${index}/contributions`,
        ),
      );
      setRoundIndexView(index);
      setRoundPayments(
        Array.isArray(data)
          ? data
          : normalizeList(data, ["items", "contributions", "data"]),
      );
      const round = roundList.find((r) => (r.index ?? -1) === index) ?? roundList[index];
      if (round?.id) {
        try {
          const { bffFetch } = await import("@/lib/bff-fetch");
          const po = await bffFetch<unknown>(
            `/tontine-rounds/${round.id}/payouts`,
          );
          setRoundPayouts(
            Array.isArray(po)
              ? po
              : normalizeList(po, ["items", "payouts", "data"]),
          );
        } catch {
          setRoundPayouts([]);
        }
      } else {
        setRoundPayouts([]);
      }
      return data;
    }, { success: t("tontines.payoutsTitle", { n: index }) });

  const moveInList = (
    list: string[],
    index: number,
    dir: -1 | 1,
    setter: (v: string[]) => void,
  ) => {
    const next = [...list];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    setter(next);
  };

  const searchUsers = () =>
    void action.run(async () => {
      const data = await import("@/lib/bff-fetch").then(({ bffFetch }) =>
        bffFetch<unknown>(`/users/search?q=${encodeURIComponent(searchQ)}`),
      );
      setSearchHits(
        normalizeList(data, ["items", "users", "data", "results"]),
      );
      return data;
    });

  const invite = () =>
    void action.mutate(
      `/tontines/${id}/members`,
      { method: "POST", body: JSON.stringify({ userId: inviteUserId }) },
      { success: t("tontines.okInvite"), onDone: () => { markChecklist("invited_someone"); reload(); } },
    );

  const accept = () =>
    void action.mutate(
      `/tontines/${id}/members/me/accept`,
      { method: "POST" },
      { success: t("tontines.okAccepted"), onDone: reload },
    );

  const leave = () =>
    void action.mutate(
      `/tontines/${id}/members/me`,
      { method: "DELETE" },
      {
        success: t("tontines.okLeft"),
        onDone: () => router.push("/app/tontines"),
      },
    );

  const start = () =>
    void action.mutate(
      `/tontines/${id}/start`,
      { method: "POST" },
      { success: t("tontines.okStarted"), onDone: reload },
    );

  const cancel = () => {
    if (!confirm(t("tontines.confirmCancel"))) return;
    void action.mutate(
      `/tontines/${id}/cancel`,
      { method: "POST" },
      { success: t("tontines.okCancelled"), onDone: reload },
    );
  };

  const attest = (index: number, uid: string) =>
    void action.mutate(
      `/tontines/${id}/rounds/${index}/contributions`,
      {
        method: "POST",
        body: JSON.stringify({ payerUserId: uid, method: "cash" }),
      },
      { success: t("tontines.okAttest"), onDone: () => { markChecklist("paid_or_cotised"); reload(); } },
    );

  const completeRound = (index: number) =>
    void action.mutate(
      `/tontines/${id}/rounds/${index}/complete`,
      { method: "POST" },
      { success: t("tontines.okClosed"), onDone: reload },
    );

  const disburse = () => {
    if (disburseRound == null && !disburseAscaLoanId) return;
    const destination =
      disburseMethod === "mobile_money"
        ? { provider: railSlug(disburseProvider), phone: disbursePhone }
        : disburseMethod === "cash"
          ? { handlerName: "Cash desk", notes: "Remise en main propre" }
          : {
              iban: "BI00",
              bankName: "Banque",
              accountHolder: "Bénéficiaire",
            };
    if (disburseAscaLoanId) {
      void action.mutate(
        `/tontines/${id}/asca/loans/${disburseAscaLoanId}/disburse`,
        {
          method: "POST",
          body: JSON.stringify({
            method: disburseMethod === "bank_transfer" ? "cash" : disburseMethod,
            destination,
            reason: "Décaissement prêt ASCA",
          }),
        },
        {
          success: "Demande de décaissement prêt créée",
          onDone: () => {
            setDisburseAscaLoanId(null);
            void asca.refresh();
            reload();
          },
        },
      );
      return;
    }
    void action.mutate(
      `/tontines/${id}/rounds/${disburseRound}/disburse`,
      {
        method: "POST",
        body: JSON.stringify({
          method: disburseMethod,
          destination,
          reason: "Décaissement tour tontine",
        }),
      },
      {
        success: t("tontines.okDisburse"),
        onDone: () => {
          setDisburseRound(null);
          reload();
        },
      },
    );
  };

  if (!id) return <Alert tone="rose">{t("pots.missingId")}</Alert>;

  if (paying && ton && openRound?.index != null) {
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

  const requestLoan = () =>
    void action.mutate(
      `/tontines/${id}/asca/loans`,
      {
        method: "POST",
        body: JSON.stringify({
          principal: Number(loanAmount),
          purpose: loanPurpose.trim() || undefined,
        }),
      },
      {
        success: t("m.asca_loan_status_requested"),
        onDone: () => {
          setLoanAmount("");
          setLoanPurpose("");
          void asca.refresh();
        },
      },
    );

  const defaultLoan = (loanId: string) => {
    if (!confirm(`${t("m.asca_mark_default")} ?`)) return;
    void action.mutate(
      `/tontines/${id}/asca/loans/${loanId}/default`,
      { method: "POST" },
      {
        success: t("m.asca_loan_status_defaulted"),
        onDone: () => void asca.refresh(),
      },
    );
  };

  return (
    <div className="space-y-6">
      <LocalDataHint show={detail.fromCache || rounds.fromCache} />
      <TopAppBar
        title={t("m.tontine_detail_title_fallback")}
        back="/app/tontines"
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

      {ton && (
        <>
          {perms.isInvited ? (
            <InvitationBanner busy={action.busy} onAccept={accept} onDecline={leave} />
          ) : null}
          <TontineHeaderCard
            tontine={ton}
            acceptedCount={perms.acceptedCount}
            showCode={perms.canInvite}
          />
          <div className="flex gap-2">
            {perms.canOpenChat ? (
              <Link
                href={`/app/chat?room=${ton.chatRoomId}`}
                onClick={() => markChecklist("joined_chat")}
                className="flex min-h-12 flex-1 items-center justify-center rounded-full bg-[var(--secondary-container)] text-sm font-semibold text-[color:var(--on-secondary-container)]"
              >
                {t("m.social_action_discuss")}
              </Link>
            ) : null}
            {perms.canPay ? (
              <button
                type="button"
                onClick={() => setPaying(true)}
                className="min-h-12 flex-1 rounded-full bg-brand-500 text-sm font-semibold text-white"
              >
                {t("m.tontine_action_pay_short")}
              </button>
            ) : null}
          </div>

          {(() => {
            const code = ton.invitationCode ?? ton.inviteCode ?? ton.joinCode ?? "";
            const open =
              !ton.status || ton.status === "recruiting" || ton.status === "draft";
            if (!code || !open || !perms.canInvite) return null;
            const inviteUrl = portalOrigin ? `${portalOrigin}/invite/${code}` : null;
            const title = ton.title ?? ton.name ?? t("invite.circle");
            return (
              <Panel title={t("invite.title")}>
                <InviteLinkPanel
                  hint={t("invite.shareHintTontine")}
                  url={inviteUrl}
                  busy={!inviteUrl}
                  shareText={t("invite.shareText", {
                    title,
                    url: inviteUrl ?? "",
                  })}
                  otherLabel={t("invite.otherMember")}
                >
                  <Field label={t("tontines.searchMember")}>
                    <div className="flex gap-2">
                      <input
                        className={inputClass}
                        value={searchQ}
                        onChange={(e) => setSearchQ(e.target.value)}
                        placeholder={t("tontines.searchPlaceholder")}
                      />
                      <Btn
                        variant="secondary"
                        disabled={!searchQ.trim() || action.busy}
                        onClick={searchUsers}
                      >
                        {t("tontines.searchBtn")}
                      </Btn>
                    </div>
                  </Field>
                  {searchHits.length > 0 && (
                    <ul className="max-h-40 space-y-1 overflow-auto text-sm">
                      {searchHits.map((u) => (
                        <li key={u.id}>
                          <button
                            type="button"
                            className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-brand-50"
                            onClick={() => {
                              if (u.id) setInviteUserId(u.id);
                            }}
                          >
                            {`${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
                              u.email ||
                              u.id}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Field label={t("tontines.userIdInvite")}>
                    <input
                      className={inputClass}
                      value={inviteUserId}
                      onChange={(e) => setInviteUserId(e.target.value)}
                    />
                  </Field>
                  <Btn
                    disabled={!inviteUserId || action.busy || seatsFull}
                    onClick={invite}
                  >
                    {t("common.invite")}
                  </Btn>
                </InviteLinkPanel>
              </Panel>
            );
          })()}

          {ton.type === "asca" && (
            <Panel title="Fonds ASCA">
              <div className="flex flex-wrap gap-3 text-sm">
                <Badge>
                  Total :{" "}
                  {money(
                    asca.data?.fundTotal,
                    displayCurrency(asca.data?.currency ?? ton.currency, ton.country),
                  )}
                </Badge>
                <Badge tone="info">
                  Disponible :{" "}
                  {money(
                    asca.data?.fundAvailable,
                    displayCurrency(asca.data?.currency ?? ton.currency, ton.country),
                  )}
                </Badge>
                <Badge>
                  Fonds social :{" "}
                  {money(
                    asca.data?.socialFundTotal,
                    displayCurrency(asca.data?.currency ?? ton.currency, ton.country),
                  )}
                </Badge>
                <Badge tone="info">
                  Parts : {asca.data?.totalShares ?? "—"}
                </Badge>
              </div>
              {asca.loading && (
                <p className="mt-2 text-xs text-brand-600">{t("common.loading")}</p>
              )}
              {asca.error && (
                <div className="mt-2">
                  <Alert>{asca.error}</Alert>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <div className="min-w-[10rem] flex-1">
                  <Field label="Montant dépôt">
                    <input
                      className={inputClass}
                      type="number"
                      min={1}
                      value={ascaDepositAmount}
                      onChange={(e) => setAscaDepositAmount(e.target.value)}
                    />
                  </Field>
                </div>
                <Field label="Mode">
                  <select
                    className={inputClass}
                    value={ascaDepositMode}
                    onChange={(e) =>
                      setAscaDepositMode(e.target.value as "cash" | "mm")
                    }
                  >
                    <option value="cash">Cash</option>
                    <option value="mm">Mobile Money</option>
                  </select>
                </Field>
                {ascaDepositMode === "mm" && (
                  <MmPayFields
                    country={payMarket.country || ton.country || ""}
                    capability="collection"
                    provider={ascaDepositProvider}
                    onProvider={setAscaDepositProvider}
                    phone={ascaDepositPhone}
                    onPhone={setAscaDepositPhone}
                  />
                )}
                <Btn
                  disabled={
                    action.busy ||
                    Number(ascaDepositAmount) <= 0 ||
                    (ascaDepositMode === "mm" &&
                      (!ascaDepositProvider || !ascaDepositPhone))
                  }
                  onClick={() => {
                    if (ascaDepositMode === "mm") {
                      void action.mutate(
                        `/tontines/${id}/asca/deposits/mobile-money`,
                        {
                          method: "POST",
                          body: JSON.stringify({
                            amount: Number(ascaDepositAmount),
                            provider: railSlug(ascaDepositProvider),
                            payerPhone: ascaDepositPhone,
                          }),
                        },
                        {
                          success: "Dépôt MM initié — validez sur le téléphone",
                          onDone: () => {
                            setAscaDepositAmount("");
                            void asca.refresh();
                          },
                        },
                      );
                      return;
                    }
                    void action.mutate(
                      `/tontines/${id}/asca/deposits`,
                      {
                        method: "POST",
                        body: JSON.stringify({
                          amount: Number(ascaDepositAmount),
                        }),
                      },
                      {
                        success: "Dépôt ASCA enregistré",
                        onDone: () => {
                          setAscaDepositAmount("");
                          void asca.refresh();
                        },
                      },
                    );
                  }}
                >
                  {ascaDepositMode === "mm" ? "Déposer MM" : "Déposer cash"}
                </Btn>
              </div>

              {perms.isAdmin &&
                asca.data?.settings?.allowWelfare !== false && (
                  <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-ink/[0.06] pt-4">
                    <p className="w-full text-xs font-semibold text-ink">
                      Fonds social (welfare)
                    </p>
                    <Field label="Bénéficiaire (userId)">
                      <input
                        className={inputClass}
                        value={welfareUserId}
                        onChange={(e) => setWelfareUserId(e.target.value)}
                        placeholder="uuid membre"
                      />
                    </Field>
                    <Field label="Montant">
                      <input
                        className={inputClass}
                        type="number"
                        min={1}
                        value={welfareAmount}
                        onChange={(e) => setWelfareAmount(e.target.value)}
                      />
                    </Field>
                    <Field label="Note">
                      <input
                        className={inputClass}
                        value={welfareNote}
                        onChange={(e) => setWelfareNote(e.target.value)}
                      />
                    </Field>
                    <Btn
                      disabled={
                        action.busy ||
                        !welfareUserId ||
                        Number(welfareAmount) <= 0
                      }
                      onClick={() =>
                        void action.mutate(
                          `/tontines/${id}/asca/welfare`,
                          {
                            method: "POST",
                            body: JSON.stringify({
                              beneficiaryUserId: welfareUserId,
                              amount: Number(welfareAmount),
                              note: welfareNote || undefined,
                            }),
                          },
                          {
                            success: "Aide fonds social versée",
                            onDone: () => {
                              setWelfareAmount("");
                              setWelfareNote("");
                              void asca.refresh();
                            },
                          },
                        )
                      }
                    >
                      Verser welfare
                    </Btn>
                  </div>
                )}

              {perms.isAdmin && (
                <div className="mt-4 space-y-3 border-t border-ink/[0.06] pt-4">
                  <label className="flex items-center gap-2 text-xs text-ink-mute">
                    <input
                      type="checkbox"
                      checked={ascaOpenNext}
                      onChange={(e) => setAscaOpenNext(e.target.checked)}
                    />
                    Ouvrir le cycle suivant
                  </label>
                  <label className="flex items-center gap-2 text-xs text-ink-mute">
                    <input
                      type="checkbox"
                      checked={ascaCloseMm}
                      onChange={(e) => setAscaCloseMm(e.target.checked)}
                    />
                    Share-out via Mobile Money
                  </label>
                  {ascaCloseMm && (
                    <div className="space-y-2">
                      <p className="text-xs text-ink-mute">
                        Destinations MM par membre (parts / solde)
                      </p>
                      {(asca.data?.accounts ?? []).map((a) => (
                        <div
                          key={a.userId}
                          className="grid gap-2 sm:grid-cols-3 text-sm"
                        >
                          <span className="text-xs text-ink-mute">
                            {labelForUserId(a.userId)} ·{" "}
                            {money(
                              a.balance,
                              displayCurrency(asca.data?.currency ?? ton.currency, ton.country),
                            )}{" "}
                            · {a.shares ?? 0} parts
                          </span>
                          <OperatorPicker
                            providers={disburseProviderList}
                            value={shareOutDest[a.userId ?? ""]?.provider ?? ""}
                            onChange={(key) =>
                              setShareOutDest((prev) => ({
                                ...prev,
                                [a.userId ?? ""]: {
                                  provider: key,
                                  phone: prev[a.userId ?? ""]?.phone ?? "",
                                },
                              }))
                            }
                          />
                          <input
                            className={inputClass}
                            placeholder={payMarket.country ? marketDial(payMarket.country) : "+"}
                            value={shareOutDest[a.userId ?? ""]?.phone ?? ""}
                            onChange={(e) =>
                              setShareOutDest((prev) => ({
                                ...prev,
                                [a.userId ?? ""]: {
                                  provider:
                                    prev[a.userId ?? ""]?.provider ?? "",
                                  phone: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  <Btn
                    variant="secondary"
                    disabled={action.busy}
                    onClick={() => {
                      if (!confirm("Clôturer le cycle ASCA ?")) return;
                      const destinations = ascaCloseMm
                        ? Object.entries(shareOutDest)
                            .filter(([, d]) => d.provider && d.phone)
                            .map(([userId, d]) => ({
                              userId,
                              provider: railSlug(d.provider),
                              phone: d.phone,
                            }))
                        : undefined;
                      void action.mutate(
                        `/tontines/${id}/asca/close-cycle`,
                        {
                          method: "POST",
                          body: JSON.stringify({
                            openNext: ascaOpenNext,
                            disbursementMethod: ascaCloseMm
                              ? "mobile_money"
                              : "cash",
                            destinations,
                          }),
                        },
                        {
                          success: ascaCloseMm
                            ? "Cycle clôturé — payouts MM créés"
                            : "Cycle ASCA clôturé",
                          onDone: reload,
                        },
                      );
                    }}
                  >
                    Clôturer le cycle
                  </Btn>
                </div>
              )}
              {perms.isAdmin &&
                (asca.data?.loans ?? []).some(
                  (l) => (l.status ?? "").toLowerCase() === "requested",
                ) && (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold text-ink">
                      Prêts en attente
                    </p>
                    {(asca.data?.loans ?? [])
                      .filter(
                        (l) => (l.status ?? "").toLowerCase() === "requested",
                      )
                      .map((loan) => (
                        <div
                          key={loan.id}
                          className="flex flex-wrap items-center gap-2 text-sm"
                        >
                          <span>
                            {labelForUserId(loan.borrowerUserId)} ·{" "}
                            {money(
                              loan.principal,
                              displayCurrency(asca.data?.currency ?? ton.currency, ton.country),
                            )}
                          </span>
                          <Btn
                            disabled={action.busy || !loan.id}
                            onClick={() =>
                              void action.mutate(
                                `/tontines/${id}/asca/loans/${loan.id}/decide`,
                                {
                                  method: "POST",
                                  body: JSON.stringify({ approve: true }),
                                },
                                {
                                  success: "Prêt approuvé",
                                  onDone: () => void asca.refresh(),
                                },
                              )
                            }
                          >
                            Approuver
                          </Btn>
                          <Btn
                            variant="secondary"
                            disabled={action.busy || !loan.id}
                            onClick={() =>
                              void action.mutate(
                                `/tontines/${id}/asca/loans/${loan.id}/decide`,
                                {
                                  method: "POST",
                                  body: JSON.stringify({ approve: false }),
                                },
                                {
                                  success: "Prêt rejeté",
                                  onDone: () => void asca.refresh(),
                                },
                              )
                            }
                          >
                            Rejeter
                          </Btn>
                        </div>
                      ))}
                  </div>
                )}
              {ton.status === "active" && perms.isMember && !perms.isInvited ? (
                <div className="mt-4 space-y-2 border-t border-ink/[0.06] pt-4">
                  <p className="text-sm font-semibold text-ink">
                    {t("m.asca_loan_request_title")}
                  </p>
                  <input className="m-input" inputMode="numeric" aria-label={t("m.asca_amount_label", { a: displayCurrency(asca.data?.currency ?? ton.currency, ton.country) })} placeholder={t("m.asca_amount_label", { a: displayCurrency(asca.data?.currency ?? ton.currency, ton.country) })} value={loanAmount} onChange={(e) => setLoanAmount(e.target.value.replace(/\D/g, ""))} />
                  <input className="m-input" aria-label={t("pots.reason")} placeholder={t("pots.reason")} value={loanPurpose} onChange={(e) => setLoanPurpose(e.target.value)} />
                  <Btn disabled={action.busy || !(Number(loanAmount) > 0)} onClick={requestLoan}>
                    {t("m.asca_request_loan")}
                  </Btn>
                </div>
              ) : null}
              {perms.isAdmin &&
                (asca.data?.loans ?? [])
                  .filter((l) => ["approved", "disbursed", "repaying"].includes((l.status ?? "").toLowerCase()))
                  .map((loan) => (
                    <div key={`default-${loan.id}`} className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span>
                        {labelForUserId(loan.borrowerUserId)} · {money(loan.amountOwed ?? loan.principal, displayCurrency(asca.data?.currency ?? ton.currency, ton.country))} · {t(`m.asca_loan_status_${(loan.status ?? "").toLowerCase()}`)}
                      </span>
                      <Btn variant="danger" className="text-xs" disabled={action.busy || !loan.id} onClick={() => defaultLoan(loan.id!)}>
                        {t("m.asca_mark_default")}
                      </Btn>
                    </div>
                  ))}
              {(asca.data?.loans ?? []).some((l) => {
                  const st = (l.status ?? "").toLowerCase();
                  return st === "disbursed" || st === "repaying";
                }) && (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold text-ink">
                      Remboursements (capital + intérêts)
                    </p>
                    {(asca.data?.loans ?? [])
                      .filter((l) => {
                        const st = (l.status ?? "").toLowerCase();
                        return st === "disbursed" || st === "repaying";
                      })
                      .map((loan) => (
                        <div
                          key={`repay-${loan.id}`}
                          className="flex flex-wrap items-center gap-2 text-sm"
                        >
                          <span>
                            {labelForUserId(loan.borrowerUserId)} · dû{" "}
                            {money(
                              loan.amountOwed ?? loan.principal,
                              displayCurrency(asca.data?.currency ?? ton.currency, ton.country),
                            )}
                          </span>
                          <Btn
                            variant="secondary"
                            disabled={action.busy || !loan.id}
                            onClick={() => {
                              const amount = Number(
                                loan.amountOwed ?? loan.principal ?? 0,
                              );
                              if (!loan.id || amount <= 0) return;
                              void action.mutate(
                                `/tontines/${id}/asca/loans/${loan.id}/repay`,
                                {
                                  method: "POST",
                                  body: JSON.stringify({
                                    amount,
                                    method: "cash",
                                  }),
                                },
                                {
                                  success: "Remboursement cash enregistré",
                                  onDone: () => void asca.refresh(),
                                },
                              );
                            }}
                          >
                            Cash (solde)
                          </Btn>
                          <Btn
                            disabled={action.busy || !loan.id}
                            onClick={() => {
                              setRepayAscaLoanId(loan.id ?? null);
                              setRepayAscaAmount(
                                String(
                                  loan.amountOwed ?? loan.principal ?? "",
                                ),
                              );
                            }}
                          >
                            Mobile Money
                          </Btn>
                        </div>
                      ))}
                  </div>
                )}
              {perms.isAdmin &&
                (asca.data?.loans ?? []).some(
                  (l) =>
                    (l.status ?? "").toLowerCase() === "approved" && !l.payoutId,
                ) && (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold text-ink">
                      Prêts à décaisser
                    </p>
                    {(asca.data?.loans ?? [])
                      .filter(
                        (l) =>
                          (l.status ?? "").toLowerCase() === "approved" &&
                          !l.payoutId,
                      )
                      .map((loan) => (
                        <div
                          key={`disburse-${loan.id}`}
                          className="flex flex-wrap items-center gap-2 text-sm"
                        >
                          <span>
                            {labelForUserId(loan.borrowerUserId)} ·{" "}
                            {money(
                              loan.principal,
                              displayCurrency(asca.data?.currency ?? ton.currency, ton.country),
                            )}
                          </span>
                          <Btn
                            variant="secondary"
                            disabled={action.busy || !loan.id}
                            onClick={() =>
                              void action.mutate(
                                `/tontines/${id}/asca/loans/${loan.id}/disburse`,
                                {
                                  method: "POST",
                                  body: JSON.stringify({ method: "cash" }),
                                },
                                {
                                  success: "Prêt décaissé (cash)",
                                  onDone: () => void asca.refresh(),
                                },
                              )
                            }
                          >
                            Cash
                          </Btn>
                          <Btn
                            disabled={action.busy || !loan.id}
                            onClick={() => {
                              setDisburseAscaLoanId(loan.id ?? null);
                              setDisburseMethod("mobile_money");
                            }}
                          >
                            Mobile Money
                          </Btn>
                        </div>
                      ))}
                  </div>
                )}
              {(asca.data?.loans ?? []).some(
                (l) =>
                  (l.status ?? "").toLowerCase() === "approved" && !!l.payoutId,
              ) && (
                <p className="mt-3 text-xs text-ink-mute">
                  Décaissement MM en cours d’approbation / exécution via Payouts.
                </p>
              )}
            </Panel>
          )}


          <SegmentedTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "rounds", label: t("tontines.tabRounds"), hint: t("tontines.tabRoundsHint") },
              { id: "people", label: t("tontines.tabMembers"), hint: t("tontines.tabMembersHint") },
              { id: "overview", label: t("tontines.tabActions"), hint: t("tontines.tabActionsHint") },
              { id: "setup", label: t("tontines.tabOrder"), hint: t("tontines.tabOrderHint") },
            ]}
          />

          {tab === "overview" && (
            <div className="space-y-4">
          <Panel title={t("tontines.tabActions")}>
            <div className="flex flex-wrap gap-2">
              {perms.isInvited ? (
                <Btn variant="secondary" onClick={accept} disabled={action.busy}>
                  {t("m.tontine_detail_accept_invitation")}
                </Btn>
              ) : null}
              {perms.canStart ? (
                <Btn onClick={start} disabled={action.busy || !rosterReady}>
                  {t("m.tontine_more_start")}
                </Btn>
              ) : null}
              {perms.canCancel ? (
                <Btn variant="danger" onClick={cancel} disabled={action.busy}>
                  {t("m.tontine_more_cancel")}
                </Btn>
              ) : null}
              {perms.canLeave ? (
                <Btn variant="ghost" onClick={leave} disabled={action.busy}>
                  {t("m.tontine_more_leave")}
                </Btn>
              ) : null}
            </div>
          </Panel>
            </div>
          )}

          {tab === "people" && (
            <div className="space-y-4">
            <Panel title={`${t("tontines.tabMembers")} (${members.length})`}>
              {seatLimit > 0 ? (
                <p className="mb-2 text-xs font-semibold text-ink-mute">
                  {t("tontines.seatCap", { taken: seatTaken, seats: seatLimit })}
                  {rosterReady ? ` · ${t("tontines.startCycle")}` : ""}
                </p>
              ) : null}
              {members.length === 0 ? (
                <EmptyState>{t("tontines.noMembers")}</EmptyState>
              ) : (
                <ul className="divide-y divide-brand-100">
                  {members.map((m, i) => {
                    const uid = m.userId ?? m.user?.id ?? m.id;
                    const label = memberDisplayName(
                      m,
                      t("tontines.memberN", { n: i + 1 }),
                    );
                    return (
                      <li
                        key={uid ?? i}
                        className="flex items-center justify-between gap-2 py-2 text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <MemberAvatar
                            name={label}
                            avatarUrl={m.user?.avatar}
                            size="sm"
                            trustRing={
                              !!(
                                (uid && trustByUser[uid]?.currentStreak) ||
                                (uid && trustByUser[uid]?.level)
                              )
                            }
                          />
                          <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-medium text-brand-900">{label}</p>
                            {uid ? (
                              <MemberTrustBadge
                                signals={trustByUser[uid]}
                                size="xs"
                              />
                            ) : null}
                          </div>
                          <p className="text-xs text-ink-mute">
                            {m.role === "admin" ? "Admin · " : ""}
                            <TontineBadge kind="member" value={m.status} />
                          </p>
                          </div>
                        </div>
                        {uid ? (
                          <Btn
                            variant="ghost"
                            className="text-xs"
                            onClick={() => setPayerUserId(uid)}
                          >
                            {t("tontines.selectPayer")}
                          </Btn>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
            </div>
          )}

          {tab === "setup" && (
            <div className="space-y-4">
            <Panel title={t("tontines.rotationOrder")}>
              <p className="mb-3 text-xs text-ink-mute">
                {t("tontines.rotationHint")} ({ton.orderStrategy ?? "fixed"})
              </p>
              <div className="flex flex-wrap gap-2">
                <Btn
                  variant="secondary"
                  onClick={() => {
                    ensureOrderSeed();
                  }}
                >
                  {t("tontines.loadMembers")}
                </Btn>
                <Btn
                  disabled={!orderIds.length || action.busy}
                  onClick={saveOrder}
                >
                  {t("tontines.saveOrder")}
                </Btn>
                {(ton.orderStrategy === "vote" || !ton.orderStrategy) && (
                  <>
                    <Btn variant="secondary" onClick={loadVotes}>
                      {t("tontines.seeVotes")}
                    </Btn>
                    <Btn
                      variant="mint"
                      disabled={!voteOrder.length || action.busy}
                      onClick={submitVote}
                    >
                      {t("tontines.voteOrder")}
                    </Btn>
                  </>
                )}
              </div>
              {orderIds.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {orderIds.map((uid, i) => {
                    const m = members.find(
                      (x) => (x.userId ?? x.user?.id) === uid,
                    );
                    const label =
                      `${m?.user?.firstName ?? ""} ${m?.user?.lastName ?? ""}`.trim() ||
                      uid.slice(0, 8);
                    return (
                      <li
                        key={uid}
                        className="flex items-center justify-between gap-2 rounded-lg bg-surface-sunken/50 px-2 py-1.5 text-sm"
                      >
                        <span>
                          {i + 1}. {label}
                        </span>
                        <span className="flex gap-1">
                          <Btn
                            variant="ghost"
                            className="text-xs"
                            onClick={() =>
                              moveInList(orderIds, i, -1, setOrderIds)
                            }
                          >
                            ↑
                          </Btn>
                          <Btn
                            variant="ghost"
                            className="text-xs"
                            onClick={() =>
                              moveInList(orderIds, i, 1, setOrderIds)
                            }
                          >
                            ↓
                          </Btn>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {ton.orderStrategy === "vote" && voteOrder.length > 0 && (
                <div className="mt-4 border-t border-ink/[0.06] pt-3">
                  <p className="mb-2 text-xs font-semibold text-ink-mute">
                    {t("tontines.myVote")}
                  </p>
                  <ul className="space-y-1">
                    {voteOrder.map((uid, i) => (
                      <li
                        key={`v-${uid}`}
                        className="flex items-center justify-between rounded-lg px-2 py-1 text-sm"
                      >
                        <span>
                          {i + 1}. {uid.slice(0, 8)}…
                        </span>
                        <span className="flex gap-1">
                          <Btn
                            variant="ghost"
                            className="text-xs"
                            onClick={() =>
                              moveInList(voteOrder, i, -1, setVoteOrder)
                            }
                          >
                            ↑
                          </Btn>
                          <Btn
                            variant="ghost"
                            className="text-xs"
                            onClick={() =>
                              moveInList(voteOrder, i, 1, setVoteOrder)
                            }
                          >
                            ↓
                          </Btn>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {votesData != null && (
                <pre className="mt-3 max-h-40 overflow-auto rounded-xl bg-mint-50 p-3 text-xs">
                  {JSON.stringify(votesData, null, 2)}
                </pre>
              )}
            </Panel>
            </div>
          )}

          {tab === "rounds" && (
            <div className="space-y-4">
            <Panel title={t("tontines.rounds", { n: roundList.length })}>
              {rounds.loading && !roundList.length ? (
                <p className="text-sm text-brand-600">{t("common.loading")}</p>
              ) : roundList.length === 0 ? (
                <EmptyState>
                  {t("tontines.noRounds")}
                </EmptyState>
              ) : (
                <ul className="space-y-3">
                  {roundList.map((r, i) => {
                    const index = r.index ?? i;
                    return (
                      <li
                        key={r.id ?? index}
                        className="rounded-xl border border-brand-100 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-medium text-brand-900">
                              {t("tontines.roundN", { n: index })}
                            </p>
                            <p className="text-xs text-brand-600">
                              {r.beneficiaryUserId
                                ? `${t("tontines.beneficiary")} ${labelForUserId(r.beneficiaryUserId)}`
                                : "—"}
                            </p>
                          </div>
                          <TontineBadge kind="round" value={r.status} />
                        </div>
                        {perms.canManageRound && String(r.status).toLowerCase() === "open" ? (
                          <div className="mt-2">
                            <p className="text-xs text-ink-mute">{t("m.tontine_cash_attest_hint")}</p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {members
                                .filter((m) => memberUserId(m) && ["accepted", "active"].includes((m.status ?? "").toLowerCase()))
                                .map((m) => {
                                  const uid = memberUserId(m);
                                  const name = labelForUserId(uid);
                                  return (
                                    <Btn key={uid} variant="secondary" className="text-xs" disabled={action.busy} onClick={() => { if (confirm(t("m.tontine_attest_cash_dialog_message_named", { a: name }))) attest(index, uid); }}>
                                      {t("m.tontine_attest_cash_chip_named", { a: name })}
                                    </Btn>
                                  );
                                })}
                            </div>
                          </div>
                        ) : null}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {perms.canPay && String(r.status).toLowerCase() === "open" ? (
                            <Btn className="text-xs" onClick={() => setPaying(true)}>
                              {t("m.tontine_action_pay_short")}
                            </Btn>
                          ) : null}
                          <Btn variant="ghost" className="text-xs" onClick={() => loadRoundPayments(index)}>
                            {t("tontines.payouts")}
                          </Btn>
                          {perms.canManageRound && String(r.status).toLowerCase() === "open" ? (
                            <Btn variant="ghost" className="text-xs" onClick={() => { if (confirm(`${t("m.tontine_more_complete_round")} ?`)) completeRound(index); }}>
                              {t("m.tontine_more_complete_round")}
                            </Btn>
                          ) : null}
                          {perms.isAdmin && Number(r.collectedAmount ?? 0) > 0 ? (
                            <Btn variant="secondary" className="text-xs" onClick={() => setDisburseRound(index)}>
                              {t("tontines.disburse")}
                            </Btn>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

          {roundIndexView != null && (
            <Panel title={`${t("tontines.payouts")} — ${t("m.tontine_detail_round_index", { a: roundIndexView })}`}>
              {roundPayments.length === 0 ? (
                <EmptyState>{t("tontines.noPayouts")}</EmptyState>
              ) : (
                <ul className="divide-y divide-ink/[0.06]">
                  {roundPayments.map((p, i) => {
                    const row = p as Record<string, unknown>;
                    return (
                      <li key={String(row.id ?? i)} className="py-2 text-sm">
                        <span className="font-medium text-ink">
                          {labelForUserId(String(row.payerUserId ?? row.userId ?? ""))}
                        </span>
                        <span className="text-ink-mute">
                          {" "}
                          · {String(row.status ?? "—")} ·{" "}
                          {String(row.method ?? row.paymentMethod ?? "")}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {roundPayouts.length > 0 && (
                <ul className="mt-4 space-y-1 border-t border-ink/[0.06] pt-3 text-sm">
                  {roundPayouts.map((p, i) => {
                    const row = p as { id?: string; status?: string; grossAmount?: number; netAmount?: number };
                    return (
                      <li key={row.id ?? i} className="flex justify-between gap-3">
                        <span className="text-ink">{money(row.netAmount ?? row.grossAmount, displayCurrency(ton.currency, ton.country))}</span>
                        <span className="text-ink-mute">{row.status ? t("m.tontine_payout_status", { a: t(`m.tontine_payout_status_${row.status.toLowerCase()}`) }) : ""}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <Btn
                variant="ghost"
                className="mt-2"
                onClick={() => setRoundIndexView(null)}
              >
                {t("common.close")}
              </Btn>
            </Panel>
          )}

          {disburseRound != null && (
            <Panel title={t("tontines.disburseTitle", { n: disburseRound })}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("common.method")}>
                  <select
                    className={inputClass}
                    value={disburseMethod}
                    onChange={(e) => setDisburseMethod(e.target.value)}
                  >
                    <option value="mobile_money">{t("tontines.mm")}</option>
                    <option value="cash">{t("tontines.cash")}</option>
                    <option value="bank_transfer">{t("tontines.transfer")}</option>
                  </select>
                </Field>
                {disburseMethod === "mobile_money" && (
                  <>
                    <MmPayFields
                      country={payMarket.country}
                      capability="disbursement"
                      provider={disburseProvider}
                      onProvider={setDisburseProvider}
                      phone={disbursePhone}
                      onPhone={setDisbursePhone}
                    />
                  </>
                )}
              </div>
              <div className="mt-4 flex gap-2">
                <Btn disabled={action.busy} onClick={disburse}>
                  {t("tontines.requestDisburse")}
                </Btn>
                <Btn variant="ghost" onClick={() => setDisburseRound(null)}>
                  {t("common.close")}
                </Btn>
              </div>
            </Panel>
          )}

          {disburseAscaLoanId != null && (
            <Panel title="Décaissement prêt ASCA (Mobile Money)">
              <MmPayFields
                country={payMarket.country || ton.country || ""}
                capability="disbursement"
                provider={disburseProvider}
                onProvider={setDisburseProvider}
                phone={disbursePhone}
                onPhone={setDisbursePhone}
              />
              <div className="mt-4 flex gap-2">
                <Btn
                  disabled={
                    action.busy || !disburseProvider || !disbursePhone
                  }
                  onClick={() => {
                    setDisburseMethod("mobile_money");
                    disburse();
                  }}
                >
                  Demander le payout MM
                </Btn>
                <Btn
                  variant="ghost"
                  onClick={() => setDisburseAscaLoanId(null)}
                >
                  {t("common.close")}
                </Btn>
              </div>
            </Panel>
          )}

          {repayAscaLoanId != null && (
            <Panel title="Remboursement prêt ASCA (Mobile Money)">
              <div className="grid gap-3">
                <Field label="Montant">
                  <input
                    className={inputClass}
                    value={repayAscaAmount}
                    onChange={(e) => setRepayAscaAmount(e.target.value)}
                    type="number"
                  />
                </Field>
                <MmPayFields
                  country={payMarket.country || ton.country || ""}
                  capability="collection"
                  provider={disburseProvider}
                  onProvider={setDisburseProvider}
                  phone={disbursePhone}
                  onPhone={setDisbursePhone}
                />
              </div>
              <div className="mt-4 flex gap-2">
                <Btn
                  disabled={
                    action.busy ||
                    !disburseProvider ||
                    !disbursePhone ||
                    Number(repayAscaAmount) <= 0
                  }
                  onClick={() =>
                    void action.mutate(
                      `/tontines/${id}/asca/loans/${repayAscaLoanId}/repay/mobile-money`,
                      {
                        method: "POST",
                        body: JSON.stringify({
                          amount: Number(repayAscaAmount),
                          provider: railSlug(disburseProvider),
                          payerPhone: disbursePhone,
                        }),
                      },
                      {
                        success: "Paiement MM initié — validez sur le téléphone",
                        onDone: () => {
                          setRepayAscaLoanId(null);
                          void asca.refresh();
                        },
                      },
                    )
                  }
                >
                  Payer via Mobile Money
                </Btn>
                <Btn variant="ghost" onClick={() => setRepayAscaLoanId(null)}>
                  {t("common.close")}
                </Btn>
              </div>
            </Panel>
          )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
