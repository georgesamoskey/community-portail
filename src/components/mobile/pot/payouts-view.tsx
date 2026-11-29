"use client";

/** `PayoutsScreen` (app Android). */

import { useEffect, useState } from "react";
import { bffFetch } from "@/lib/bff-fetch";
import { useBff } from "@/lib/use-bff";
import { useGuarded } from "@/lib/use-guarded";
import { useI18n } from "@/lib/i18n/context";
import { normalizeList } from "@/lib/portal-api";
import {
  marketDial,
  providerOptionKey,
  providersPath,
  railSlug,
  type MmProvider,
} from "@/lib/mm-market";
import { disburseBody, type DisburseInput } from "@/lib/tontine";
import { payoutActions } from "@/lib/pot";
import { money } from "@/lib/ui";
import { CardSkeletons } from "../material";
import { MButton } from "../form";
import { Choice, Notice, ProviderChoices } from "../mm-form";
import { Sheet } from "../tontine-round";
import { AskSheet, type Ask } from "./reason-sheet";

type Payout = {
  id?: string;
  grossAmount?: number | string;
  feeAmount?: number | string;
  netAmount?: number | string;
  status?: string;
  method?: string;
  reason?: string;
  rejectionReason?: string;
  requestedById?: string;
  approvals?: unknown[];
};

type Balance = { collected?: number; reserved?: number; available?: number };

const STATUSES = ["requested", "approved", "processing", "completed", "failed", "rejected", "cancelled"];
const METHODS = ["mobile_money", "bank_transfer", "cash"];

export function PayoutsView({
  potId,
  currency,
  country,
  userId,
  isAdmin,
  isCreator,
  canRequest,
  onChanged,
}: {
  potId: string;
  currency: string;
  country: string;
  userId: string;
  isAdmin: boolean;
  isCreator: boolean;
  canRequest: boolean;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const list = useBff<unknown>(`/contributions/${potId}/payouts`);
  const balance = useBff<Balance>(`/contributions/${potId}/payouts/balance`);
  const action = useGuarded(() => {
    void list.refresh();
    void balance.refresh();
    onChanged();
  });
  const [ask, setAsk] = useState<Ask | null>(null);
  const [requesting, setRequesting] = useState(false);
  const payouts = normalizeList<Payout>(list.data, ["items", "payouts", "data"]);
  const available = Number(balance.data?.available ?? 0);
  const amount = (v?: number | string) => money(v, currency);
  const error = action.message?.tone === "error" ? action.message.text : null;

  const post = (path: string, body: unknown = {}) =>
    action.run(
      () => bffFetch(path, { method: "POST", body: JSON.stringify(body) }),
      t("m.payout_success_title"),
    );

  const confirm = (title: string, run: () => Promise<string>, danger?: boolean) => {
    action.setMessage(null);
    setAsk({ title, confirm: title, danger, run });
  };

  return (
    <div className="space-y-3">
      {action.message && !ask && !requesting ? <Notice tone={action.message.tone}>{action.message.text}</Notice> : null}

      <section className="m-card p-4">
        <h2 className="text-sm text-ink-mute">{t("m.payouts_balance_title")}</h2>
        <p className="text-2xl font-bold text-brand-500">{balance.data ? amount(available) : "—"}</p>
        {balance.data ? (
          <p className="text-xs text-ink-mute">
            {t("m.payouts_balance_breakdown", { a: amount(balance.data.collected), b: amount(balance.data.reserved) })}
          </p>
        ) : null}
        {balance.error ? <Notice tone="error">{balance.error}</Notice> : null}
      </section>

      {canRequest ? (
        <MButton className="w-full" disabled={!(available > 0)} onClick={() => { action.setMessage(null); setRequesting(true); }}>
          {t("m.payouts_request_button")}
        </MButton>
      ) : isAdmin ? (
        <Notice tone="warn">{t("pots.payoutLocked")}</Notice>
      ) : null}
      {isCreator ? (
        <MButton
          variant="outlined"
          className="w-full"
          disabled={action.busy}
          onClick={() => {
            action.setMessage(null);
            setAsk({
              title: t("m.payouts_refund_dialog_title"),
              message: t("m.payouts_refund_dialog_message"),
              reason: { label: t("m.payouts_refund_dialog_reason"), initial: t("m.payouts_refund_dialog_default_reason"), min: 3 },
              confirm: t("m.payouts_refund_dialog_confirm"),
              danger: true,
              run: (reason) => post(`/cotisations/contributions/${potId}/refund-all`, { reason }),
            });
          }}
        >
          {t("m.payouts_refund_all")}
        </MButton>
      ) : null}

      {list.loading ? <CardSkeletons n={2} /> : null}
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {!list.loading && !list.error && payouts.length === 0 ? (
        <p className="px-1 py-4 text-sm text-ink-mute">{t("m.payouts_empty")}</p>
      ) : null}

      <ul className="space-y-3">
        {payouts.map((p, i) => {
          const status = p.status?.toLowerCase() ?? "";
          const method = p.method?.toLowerCase() ?? "";
          const can = payoutActions(p, userId, isAdmin);
          const path = `/payouts/${p.id}`;
          return (
            <li key={p.id ?? i} className="m-card space-y-1 p-4">
              <p className="flex items-center justify-between gap-3">
                <span className="text-base font-semibold text-ink">{amount(p.grossAmount)}</span>
                <span className="rounded-full bg-[var(--surface-variant)] px-2.5 py-0.5 text-xs font-semibold text-ink">
                  {STATUSES.includes(status) ? t(`m.payouts_status_${status}`) : (p.status ?? "—")}
                </span>
              </p>
              {p.netAmount != null ? (
                <p className="text-xs text-ink-mute">{t("m.payouts_card_fee_net", { a: amount(p.feeAmount ?? 0), b: amount(p.netAmount) })}</p>
              ) : null}
              <p className="text-xs text-ink-mute">
                {t("m.payouts_card_method_approvals", {
                  a: METHODS.includes(method) ? t(`m.payouts_method_${method}`) : (p.method ?? "—"),
                  b: p.approvals?.length ?? 0,
                })}
              </p>
              {p.reason ? <p className="text-sm text-ink-soft">{p.reason}</p> : null}
              {p.rejectionReason ? <p className="text-xs text-[#a32d21] dark:text-[#ff9d9a]">{t("m.payouts_card_rejection_reason", { a: p.rejectionReason })}</p> : null}
              {can.ownPending ? <p className="text-xs text-ink-mute">{t("m.payouts_own_request_hint")}</p> : null}
              {p.id ? (
                <div className="flex flex-wrap justify-end gap-1 pt-1">
                  {can.reject ? (
                    <MButton variant="danger" disabled={action.busy} onClick={() => { action.setMessage(null); setAsk({ title: t("m.payouts_reject_dialog_title"), reason: { label: t("m.payouts_reject_reason_label"), min: 3 }, confirm: t("m.payouts_reject_dialog_action"), danger: true, run: (reason) => post(`${path}/reject`, { reason }) }); }}>
                      {t("m.payouts_action_reject")}
                    </MButton>
                  ) : null}
                  {can.approve ? (
                    <MButton disabled={action.busy} onClick={() => confirm(t("m.payouts_action_approve"), () => post(`${path}/approve`))}>{t("m.payouts_action_approve")}</MButton>
                  ) : null}
                  {can.cancel ? (
                    <MButton variant="danger" disabled={action.busy} onClick={() => confirm(t("m.payouts_action_cancel"), () => post(`${path}/cancel`), true)}>{t("m.payouts_action_cancel")}</MButton>
                  ) : null}
                  {can.markDone ? (
                    <MButton variant="outlined" disabled={action.busy} onClick={() => confirm(t("m.payouts_action_mark_done"), () => post(`${path}/mark-completed`))}>{t("m.payouts_action_mark_done")}</MButton>
                  ) : null}
                  {can.execute ? (
                    <MButton disabled={action.busy} onClick={() => confirm(t("m.payouts_action_execute"), () => post(`${path}/execute`))}>{t("m.payouts_action_execute")}</MButton>
                  ) : null}
                  {can.confirmTransfer ? (
                    <MButton disabled={action.busy} onClick={() => confirm(t("m.payouts_action_confirm_transfer"), () => post(`${path}/mark-completed`))}>{t("m.payouts_action_confirm_transfer")}</MButton>
                  ) : null}
                  {can.sync ? (
                    <MButton variant="outlined" disabled={action.busy} onClick={() => void post(`${path}/sync`)}>{t("m.parity_b_payout_sync")}</MButton>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <AskSheet ask={ask} busy={action.busy} error={error} onClose={() => setAsk(null)} />
      <RequestSheet
        open={requesting}
        available={available}
        currency={currency}
        country={country}
        busy={action.busy}
        error={error}
        onClose={() => !action.busy && setRequesting(false)}
        onSubmit={(body) =>
          void post(`/contributions/${potId}/payouts`, body).then((outcome) => {
            if (outcome === "ok" || outcome === "unknown") setRequesting(false);
          })
        }
      />
    </div>
  );
}

function RequestSheet({
  open,
  available,
  currency,
  country,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  available: number;
  currency: string;
  country: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const [method, setMethod] = useState<DisburseInput["method"]>("mobile_money");
  const [handlerName, setHandlerName] = useState("");
  const [phone, setPhone] = useState("");
  const [providerKey, setProviderKey] = useState("");
  const [reason, setReason] = useState("");
  const res = useBff<unknown>(open && country ? providersPath(country, "disbursement") : null);
  const providers = normalizeList<MmProvider>(res.data, ["items", "providers", "data"]);
  const provider = providers.find((p) => providerOptionKey(p) === providerKey) ?? providers[0];

  useEffect(() => {
    if (!open) return;
    setValue("");
    setHandlerName("");
    setPhone("");
    setReason("");
  }, [open]);

  const gross = Number(value);
  const base = disburseBody({
    method,
    handlerName,
    provider: provider ? railSlug(providerOptionKey(provider)) : "",
    phone,
    reason,
  });
  const valid = !!base && gross >= 1 && gross <= available && reason.trim().length >= 5;

  return (
    <Sheet open={open} onClose={onClose} title={t("m.payouts_request_dialog_title")}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSubmit({ ...base, grossAmount: gross, currency });
        }}
      >
        <p className="text-sm text-ink-mute">{t("m.payouts_request_available", { a: money(available, currency) })}</p>
        <label className="block text-sm font-medium text-ink">
          {t("m.payouts_amount_label")}
          <input className="m-input mt-1.5" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(",", ".").replace(/[^\d.]/g, ""))} />
        </label>
        <div role="radiogroup" className="space-y-2">
          {(["mobile_money", "cash"] as const).map((m) => (
            <Choice key={m} selected={method === m} onClick={() => setMethod(m)} title={t(`m.payouts_method_${m}`)} />
          ))}
        </div>
        {method === "mobile_money" ? (
          <>
            <ProviderChoices providers={providers} selected={provider} onSelect={setProviderKey} loading={res.loading} error={res.error} />
            <label className="block text-sm font-medium text-ink">
              {t("m.payouts_phone_label")}
              <input className="m-input mt-1.5" type="tel" inputMode="tel" placeholder={country ? `${marketDial(country)}…` : "+…"} value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, ""))} />
            </label>
            {phone.length > 5 && !/^\+\d{8,15}$/.test(phone) ? <p className="px-1 text-xs text-ink-mute">{t("m.payouts_phone_invalid_hint")}</p> : null}
          </>
        ) : (
          <label className="block text-sm font-medium text-ink">
            {t("m.payouts_responsible_label")}
            <input className="m-input mt-1.5" value={handlerName} onChange={(e) => setHandlerName(e.target.value)} />
          </label>
        )}
        <label className="block text-sm font-medium text-ink">
          {t("m.payouts_reason_label")}
          <input className="m-input mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex justify-end gap-2">
          <MButton variant="text" onClick={onClose} disabled={busy}>{t("m.cancel")}</MButton>
          <MButton type="submit" disabled={busy || !valid}>
            {t(busy ? "m.payouts_request_sending" : "m.payouts_request_send")}
          </MButton>
        </div>
      </form>
    </Sheet>
  );
}
