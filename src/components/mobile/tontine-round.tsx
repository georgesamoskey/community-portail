"use client";

/** `TontineDialogs.kt` et `TontineManageRoundSheet` (app Android). */

import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/context";
import { bffFetch } from "@/lib/bff-fetch";
import { useBff } from "@/lib/use-bff";
import { normalizeList } from "@/lib/portal-api";
import {
  marketDial,
  providerOptionKey,
  providersPath,
  railSlug,
  type MmProvider,
} from "@/lib/mm-market";
import { disburseBody, moveItem, type DisburseInput } from "@/lib/tontine";
import { money } from "@/lib/ui";
import { BottomSheet } from "@/components/native-ux";
import { Choice, FeeCard, Notice, ProviderChoices, type Fee } from "./mm-form";
import { MButton } from "./form";

export type Payout = {
  id?: string;
  status?: string;
  requestedById?: string;
  grossAmount?: number | string;
  netAmount?: number | string;
};

export type RoundPayment = {
  id?: string;
  payerUserId?: string;
  userId?: string;
  status?: string;
  method?: string;
};

const PAYOUT_STATUS: Record<string, string> = {
  requested: "requested",
  approved: "approved",
  processing: "approved",
  completed: "completed",
  rejected: "rejected",
  failed: "rejected",
  cancelled: "cancelled",
};

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <BottomSheet allScreens open={open} onClose={onClose} title={title}>
      <div className="max-h-[70dvh] space-y-3 overflow-y-auto px-4 pb-5 pt-1">{children}</div>
    </BottomSheet>
  );
}

/** Vote ou ordre imposé : la même liste réordonnable. */
export function OrderSheet({
  open,
  title,
  help,
  confirm,
  initial,
  busy,
  error,
  labelFor,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  help: string;
  confirm: string;
  initial: string[];
  busy: boolean;
  error?: string | null;
  labelFor: (userId: string) => string;
  onClose: () => void;
  onSubmit: (order: string[]) => void;
}) {
  const { t } = useI18n();
  const [order, setOrder] = useState<string[]>([]);
  // Repart de l'ordre courant à chaque ouverture, sans écraser la saisie.
  useEffect(() => {
    if (open) setOrder(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const arrow = "inline-flex h-11 w-11 items-center justify-center rounded-full text-lg text-brand-600 disabled:opacity-30";

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="text-xs text-ink-mute">{help}</p>
      <ol>
        {order.map((id, i) => (
          <li key={id} className="flex items-center gap-1">
            <span className="w-6 text-sm text-ink-mute">{i + 1}.</span>
            <span className="min-w-0 flex-1 truncate text-sm text-ink">{labelFor(id)}</span>
            <button type="button" className={arrow} disabled={i === 0} aria-label={`↑ ${labelFor(id)}`} onClick={() => setOrder(moveItem(order, i, -1))}>↑</button>
            <button type="button" className={arrow} disabled={i === order.length - 1} aria-label={`↓ ${labelFor(id)}`} onClick={() => setOrder(moveItem(order, i, 1))}>↓</button>
          </li>
        ))}
      </ol>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex justify-end gap-2">
        <MButton variant="text" onClick={onClose}>{t("m.cancel")}</MButton>
        <MButton disabled={busy || order.length === 0} onClick={() => onSubmit(order)}>{confirm}</MButton>
      </div>
    </Sheet>
  );
}

type VoteSummary = {
  total?: number;
  expected?: number;
  scores?: { userId: string; score: number }[];
  votes?: { voterUserId: string; order: string[] }[];
};

export function VotesSheet({
  tontineId,
  open,
  labelFor,
  onClose,
}: {
  tontineId: string;
  open: boolean;
  labelFor: (userId: string) => string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const res = useBff<VoteSummary>(open ? `/tontines/${tontineId}/votes` : null);
  const data = res.data;
  // Score de Borda : le plus élevé arrive en tête.
  const ranking = [...(data?.scores ?? [])].sort((a, b) => b.score - a.score);

  return (
    <Sheet open={open} onClose={onClose} title={t("m.parity_c_votes_title")}>
      {res.loading ? <p className="text-sm text-ink-mute">{t("common.loading")}</p> : null}
      {res.error ? <Notice tone="error">{res.error}</Notice> : null}
      {data ? (
        <>
          <p className="text-sm text-ink">
            {t("m.parity_c_votes_count", { a: data.total ?? 0, b: data.expected ?? 0 })}
          </p>
          {(data.votes?.length ?? 0) === 0 ? (
            <p className="text-xs text-ink-mute">{t("m.parity_c_votes_none")}</p>
          ) : (
            <>
              <h3 className="text-sm font-semibold text-ink">{t("m.parity_c_votes_ranking")}</h3>
              <ol className="space-y-1">
                {ranking.map((row, i) => (
                  <li key={row.userId} className="flex gap-2 text-sm text-ink">
                    <span className="min-w-0 flex-1 truncate">{`${i + 1}. ${labelFor(row.userId)}`}</span>
                    <span className="text-xs text-ink-mute">{t("m.parity_c_votes_score", { a: row.score })}</span>
                  </li>
                ))}
              </ol>
              <h3 className="text-sm font-semibold text-ink">{t("m.parity_c_votes_voters")}</h3>
              {data.votes!.map((v) => (
                <p key={v.voterUserId} className="text-xs text-ink-soft">
                  {`${labelFor(v.voterUserId)} : ${v.order.map(labelFor).join(" > ")}`}
                </p>
              ))}
            </>
          )}
        </>
      ) : null}
      <div className="flex justify-end">
        <MButton variant="text" onClick={onClose}>{t("common.close")}</MButton>
      </div>
    </Sheet>
  );
}

export function DisburseSheet({
  open,
  amount,
  currency,
  country,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  amount: number;
  currency: string;
  country: string;
  busy: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (body: NonNullable<ReturnType<typeof disburseBody>>) => void;
}) {
  const { t } = useI18n();
  const [method, setMethod] = useState<DisburseInput["method"]>("cash");
  const [handlerName, setHandlerName] = useState("");
  const [phone, setPhone] = useState("");
  const [providerKey, setProviderKey] = useState("");
  const [reason, setReason] = useState("");
  const [fee, setFee] = useState<Fee | null>(null);
  const res = useBff<unknown>(open && country ? providersPath(country, "disbursement") : null);
  const providers = normalizeList<MmProvider>(res.data, ["items", "providers", "data"]);
  const provider = providers.find((p) => providerOptionKey(p) === providerKey) ?? providers[0];

  useEffect(() => {
    if (!open) return;
    setMethod("cash");
    setHandlerName("");
    setPhone("");
    setReason("");
  }, [open]);

  useEffect(() => {
    setFee(null);
    if (!open || method !== "mobile_money" || !(amount > 0)) return;
    let cancelled = false;
    const q = new URLSearchParams({ grossAmount: String(amount), currency, source: "tontine_payout" });
    if (country) q.set("countryCode", country);
    bffFetch<Fee>(`/fees/preview?${q}`)
      .then((r) => {
        if (!cancelled && typeof r.netAmount === "number") setFee(r);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, method, amount, currency, country]);

  const body = disburseBody({
    method,
    handlerName,
    provider: provider ? railSlug(providerOptionKey(provider)) : "",
    phone,
    reason,
  });

  return (
    <Sheet open={open} onClose={onClose} title={t("m.tontine_detail_disburse_dialog_title", { a: money(amount, currency), b: "" }).trim()}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (body) onSubmit(body);
        }}
      >
        <div role="radiogroup" className="space-y-2">
          {(["cash", "mobile_money"] as const).map((m) => (
            <Choice key={m} selected={method === m} onClick={() => setMethod(m)} title={t(`m.tontine_detail_disburse_method_${m}`)} />
          ))}
        </div>
        {method === "cash" ? (
          <label className="block text-sm font-medium text-ink">
            {t("m.tontine_detail_disburse_handler_name")}
            <input className="m-input mt-1.5" value={handlerName} onChange={(e) => setHandlerName(e.target.value)} />
          </label>
        ) : (
          <>
            <ProviderChoices providers={providers} selected={provider} onSelect={setProviderKey} loading={res.loading} error={res.error} />
            <label className="block text-sm font-medium text-ink">
              {t("m.tontine_detail_disburse_beneficiary_phone")}
              <input
                className="m-input mt-1.5"
                type="tel"
                inputMode="tel"
                placeholder={country ? `${marketDial(country)}…` : "+…"}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, ""))}
              />
            </label>
          </>
        )}
        <label className="block text-sm font-medium text-ink">
          {t("m.tontine_detail_disburse_reason_optional")}
          <input className="m-input mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <FeeCard fee={fee} currency={currency} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex justify-end gap-2">
          <MButton variant="text" onClick={onClose}>{t("m.cancel")}</MButton>
          <MButton type="submit" disabled={busy || !body}>
            {busy ? t("common.loading") : t("m.tontine_detail_disburse_launch")}
          </MButton>
        </div>
      </form>
    </Sheet>
  );
}

export function PayoutStatusLine({ payout, currency }: { payout: Payout; currency: string }) {
  const { t } = useI18n();
  const key = PAYOUT_STATUS[payout.status?.toLowerCase() ?? ""];
  return (
    <p className="flex justify-between gap-3 text-sm text-ink">
      <span>{money(payout.netAmount ?? payout.grossAmount, currency)}</span>
      <span className="text-ink-mute">
        {t("m.tontine_payout_status", {
          a: key ? t(`m.tontine_payout_status_${key}`) : (payout.status ?? "—"),
        })}
      </span>
    </p>
  );
}

/** Contenu de la feuille « Gérer ce tour ». */
export function ManageRound({
  collected,
  expected,
  currency,
  pending,
  payout,
  userId,
  busy,
  canDisburse,
  canComplete,
  labelFor,
  onAttest,
  onApprove,
  onDisburse,
  onComplete,
}: {
  collected: number;
  expected: number;
  currency: string;
  pending: string[];
  payout?: Payout;
  userId: string;
  busy: boolean;
  canDisburse: boolean;
  canComplete: boolean;
  labelFor: (userId: string) => string;
  onAttest: (userId: string) => void;
  onApprove: (payoutId: string) => void;
  onDisburse: () => void;
  onComplete: () => void;
}) {
  const { t } = useI18n();
  const requested = payout?.status?.toLowerCase() === "requested";
  const own = payout?.requestedById === userId;

  return (
    <>
      <p className="text-sm text-ink">
        {t("m.tontine_open_round_progress", {
          a: money(collected, currency),
          b: money(expected, currency),
          c: "",
        }).trim()}
      </p>
      <p className="text-xs text-ink-mute">{t("m.tontine_cash_attest_hint")}</p>
      {pending.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {pending.map((id) => (
            <button
              key={id}
              type="button"
              disabled={busy}
              onClick={() => onAttest(id)}
              className="min-h-10 rounded-lg border border-[var(--outline-variant)] px-3 text-sm text-ink disabled:opacity-40"
            >
              {t("m.tontine_attest_cash_chip_named", { a: labelFor(id) })}
            </button>
          ))}
        </div>
      ) : null}
      {payout ? (
        <div className="space-y-2 border-t border-[var(--outline-variant)] pt-3">
          <h3 className="text-sm font-semibold text-ink">{t("m.tontine_payout_title")}</h3>
          <PayoutStatusLine payout={payout} currency={currency} />
          {requested && !own && payout.id ? (
            <MButton className="w-full" disabled={busy} onClick={() => onApprove(payout.id!)}>
              {t("m.tontine_payout_approve")}
            </MButton>
          ) : requested && own ? (
            <p className="text-xs text-ink-mute">{t("m.payouts_own_request_hint")}</p>
          ) : null}
        </div>
      ) : null}
      {canDisburse ? (
        <MButton variant="outlined" className="w-full" disabled={busy} onClick={onDisburse}>
          {t("m.tontine_more_disburse")}
        </MButton>
      ) : null}
      {canComplete ? (
        <MButton variant="outlined" className="w-full !text-[#a32d21] dark:!text-[#ff9d9a]" disabled={busy} onClick={onComplete}>
          {t("m.tontine_more_complete_round")}
        </MButton>
      ) : null}
    </>
  );
}
