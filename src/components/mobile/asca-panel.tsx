"use client";

/** `AscaFundCard` (app Android) : totaux, actions, prêts et leurs saisies. */

import { useRef, useState, type ReactNode } from "react";
import { bffFetch } from "@/lib/bff-fetch";
import { isOpenLoan, loanActions, type AscaLoan } from "@/lib/asca";
import { useI18n } from "@/lib/i18n/context";
import {
  providerOptionKey,
  providersPath,
  railSlug,
  type MmProvider,
} from "@/lib/mm-market";
import { normalizeList } from "@/lib/portal-api";
import { useBff } from "@/lib/use-bff";
import { useMmForm } from "@/lib/use-mm-form";
import { money } from "@/lib/ui";
import { haptic } from "@/lib/native";
import { BottomSheet } from "@/components/native-ux";
import { Choice, isUncertain, Notice, PhoneField, ProviderChoices } from "./mm-form";
import { MmTracker, type TrackedPayment } from "./mm-tracker";

export type AscaOverview = {
  fundTotal?: number;
  fundAvailable?: number;
  socialFundTotal?: number;
  totalShares?: number;
  currency?: string;
  loans?: AscaLoan[];
  accounts?: Array<{ id?: string; userId?: string; balance?: number; shares?: number }>;
  settings?: { allowWelfare?: boolean };
};

type Sheet =
  | { kind: "deposit" }
  | { kind: "loan" }
  | { kind: "welfare" }
  | { kind: "close" }
  | { kind: "repay"; loan: AscaLoan }
  | { kind: "disburse"; loan: AscaLoan };

type Method = "cash" | "mobile_money";

const SUBMIT =
  "min-h-[3.25rem] w-full rounded-[14px] bg-brand-500 text-sm font-semibold text-white disabled:opacity-40";
const TONAL =
  "min-h-12 rounded-full bg-[var(--secondary-container)] px-4 text-sm font-semibold text-[color:var(--on-secondary-container)]";
const LINK = "min-h-11 px-2 text-sm font-semibold text-brand-500";

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 9);

function AmountField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      <input className="m-input mt-1.5" inputMode="numeric" value={value} onChange={(e) => onChange(digits(e.target.value))} />
    </label>
  );
}

export function AscaPanel({
  tontineId,
  currency: tontineCurrency,
  country,
  active,
  isMember,
  isAdmin,
  userId,
  memberIds,
  labelFor,
  overview,
  loading,
  error: loadError,
  onChanged,
}: {
  tontineId: string;
  currency: string;
  country: string;
  active: boolean;
  isMember: boolean;
  isAdmin: boolean;
  userId: string;
  memberIds: string[];
  labelFor: (id?: string | null) => string;
  overview: AscaOverview | null;
  loading: boolean;
  error: string | null;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const currency = overview?.currency || tontineCurrency;
  const base = `/tontines/${tontineId}/asca`;
  const collect = useMmForm(country);
  const payoutRes = useBff<unknown>(
    isAdmin && country ? providersPath(country, "disbursement") : null,
  );
  const payoutProviders = normalizeList<MmProvider>(payoutRes.data, ["items", "providers", "data"]);

  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<Method>("cash");
  const [beneficiary, setBeneficiary] = useState("");
  const [payoutKey, setPayoutKey] = useState("");
  const [payoutPhone, setPayoutPhone] = useState("");
  const [openNext, setOpenNext] = useState(true);
  const [phones, setPhones] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [tracked, setTracked] = useState<TrackedPayment | null>(null);
  const lock = useRef(false);
  const payoutProvider =
    payoutProviders.find((p) => providerOptionKey(p) === payoutKey) ?? payoutProviders[0];
  const value = Number(amount);
  const money_ = (n?: number) => (n == null ? "—" : money(n, currency));

  const open = (next: Sheet) => {
    setAmount(next.kind === "repay" ? String(Math.ceil(next.loan.amountOwed ?? next.loan.principal ?? 0)) : "");
    setNote("");
    setMethod("cash");
    setBeneficiary("");
    setFormError(null);
    setMessage(null);
    setSheet(next);
  };

  /** Un seul envoi à la fois ; un résultat incertain n'est jamais rejoué. */
  const send = async (path: string, body: unknown, success: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setFormError(null);
    setMessage(null);
    try {
      const res = await bffFetch<Partial<TrackedPayment>>(`${base}${path}`, {
        method: "POST",
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      haptic("success");
      setSheet(null);
      if (path.endsWith("/mobile-money") && res.transactionId) {
        setTracked({ ...res, transactionId: res.transactionId });
      } else {
        setMessage({ tone: "ok", text: success });
      }
      onChanged();
    } catch (e) {
      haptic("error");
      if (isUncertain(e)) {
        setSheet(null);
        setMessage({ tone: "error", text: t("m.payment_unconfirmed") });
        onChanged();
      } else if (sheet) {
        setFormError((e as Error).message);
      } else {
        setMessage({ tone: "error", text: (e as Error).message });
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const requireAmount = () => {
    if (value > 0) return true;
    setFormError(t("m.declare_amount_invalid"));
    return false;
  };

  const requireCollect = () => {
    if (!collect.phoneValid) {
      collect.setPhoneError(t(collect.local ? "m.momo_phone_invalid" : "m.momo_phone_required"));
      return false;
    }
    if (!collect.provider) {
      setFormError(t("payments.noProviders"));
      return false;
    }
    return true;
  };

  const mmBody = () => ({
    amount: value,
    provider: railSlug(providerOptionKey(collect.provider!)),
    payerPhone: collect.phone,
  });

  const submit = () => {
    if (!sheet) return;
    if (sheet.kind === "deposit" || sheet.kind === "repay") {
      if (!requireAmount()) return;
      const path = sheet.kind === "deposit" ? "/deposits" : `/loans/${sheet.loan.id}/repay`;
      const done = t(sheet.kind === "deposit" ? "m.asca_deposit" : "m.asca_repay") + " ✓";
      if (method === "mobile_money") {
        if (requireCollect()) void send(`${path}/mobile-money`, mmBody(), done);
      } else {
        void send(path, { amount: value, method: "cash" }, done);
      }
    } else if (sheet.kind === "loan") {
      if (requireAmount()) {
        void send("/loans", { principal: value, purpose: note.trim() || undefined }, t("m.asca_loan_status_requested"));
      }
    } else if (sheet.kind === "welfare") {
      if (!beneficiary) setFormError(t("m.asca_welfare_beneficiary"));
      else if (requireAmount()) {
        void send("/welfare", { beneficiaryUserId: beneficiary, amount: value, note: note.trim() || undefined }, t("m.asca_welfare_title") + " ✓");
      }
    } else if (sheet.kind === "disburse") {
      const mm = method === "mobile_money";
      if (mm && (!payoutProvider || !/^\+\d{8,15}$/.test(payoutPhone))) {
        setFormError(t("m.momo_phone_invalid"));
        return;
      }
      void send(
        `/loans/${sheet.loan.id}/disburse`,
        {
          method,
          destination: mm
            ? { provider: railSlug(providerOptionKey(payoutProvider!)), phone: payoutPhone }
            : undefined,
        },
        t("m.asca_loan_status_disbursed"),
      );
    } else {
      const mm = method === "mobile_money";
      const destinations = mm
        ? Object.entries(phones)
            .filter(([, phone]) => /^\+\d{8,15}$/.test(phone))
            .map(([id, phone]) => ({
              userId: id,
              provider: railSlug(providerOptionKey(payoutProvider!)),
              phone,
            }))
        : undefined;
      if (mm && (!payoutProvider || destinations!.length === 0)) {
        setFormError(t("m.momo_phone_required"));
        return;
      }
      void send("/close-cycle", { openNext, disbursementMethod: method, destinations }, t("m.asca_close_cycle_confirm") + " ✓");
    }
  };

  const loans = (overview?.loans ?? []).filter(isOpenLoan);
  const title: Record<Sheet["kind"], string> = {
    deposit: t("m.asca_deposit_title"),
    loan: t("m.asca_loan_request_title"),
    welfare: t("m.asca_welfare_title"),
    close: t("m.asca_close_cycle_action"),
    repay: t("m.asca_repay_title"),
    disburse: t("m.asca_loan_disburse"),
  };

  const methodChoices = (
    <div role="radiogroup" aria-label={t("m.declare_method_section")} className="space-y-2">
      <Choice selected={method === "cash"} onClick={() => setMethod("cash")} title={t("m.asca_method_cash")} />
      <Choice selected={method === "mobile_money"} onClick={() => setMethod("mobile_money")} title={t("m.asca_method_mm")} />
    </div>
  );

  let fields: ReactNode = null;
  if (sheet?.kind === "deposit" || sheet?.kind === "repay") {
    fields = (
      <>
        <AmountField label={t("m.asca_amount_label", { a: currency })} value={amount} onChange={setAmount} />
        {methodChoices}
        {method === "mobile_money" ? (
          <>
            <ProviderChoices providers={collect.providers} selected={collect.provider} onSelect={collect.setProviderKey} loading={collect.providersRes.loading} error={collect.providersRes.error} />
            <PhoneField dial={collect.dial} local={collect.local} error={collect.phoneError} onChange={collect.setPhone} />
          </>
        ) : null}
      </>
    );
  } else if (sheet?.kind === "loan") {
    fields = (
      <>
        <AmountField label={t("m.asca_amount_label", { a: currency })} value={amount} onChange={setAmount} />
        <label className="block text-sm font-medium text-ink">
          {t("pots.reason")}
          <input className="m-input mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </>
    );
  } else if (sheet?.kind === "welfare") {
    fields = (
      <>
        <div role="radiogroup" aria-label={t("m.asca_welfare_beneficiary")} className="space-y-2">
          <p className="text-sm font-medium text-ink">{t("m.asca_welfare_beneficiary")}</p>
          {memberIds.map((id) => (
            <Choice key={id} selected={beneficiary === id} onClick={() => setBeneficiary(id)} title={labelFor(id)} />
          ))}
        </div>
        <AmountField label={t("m.asca_welfare_amount", { a: currency })} value={amount} onChange={setAmount} />
        <label className="block text-sm font-medium text-ink">
          {t("m.asca_welfare_note")}
          <input className="m-input mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </>
    );
  } else if (sheet?.kind === "disburse") {
    fields = (
      <>
        <p className="text-sm text-ink">
          {labelFor(sheet.loan.borrowerUserId)} · <b>{money_(sheet.loan.principal)}</b>
        </p>
        {methodChoices}
        {method === "mobile_money" ? (
          <>
            <ProviderChoices providers={payoutProviders} selected={payoutProvider} onSelect={setPayoutKey} loading={payoutRes.loading} error={payoutRes.error} />
            <label className="block text-sm font-medium text-ink">
              {t("m.asca_phone_label")}
              <input className="m-input mt-1.5" type="tel" placeholder={collect.dial} value={payoutPhone} onChange={(e) => setPayoutPhone(e.target.value.replace(/[^\d+]/g, ""))} />
            </label>
          </>
        ) : null}
      </>
    );
  } else if (sheet?.kind === "close") {
    fields = (
      <>
        <label className="flex min-h-12 items-center justify-between gap-3 text-sm text-ink">
          {t("m.asca_open_next_cycle")}
          <input type="checkbox" className="h-5 w-5 accent-[#3c4a99]" checked={openNext} onChange={(e) => setOpenNext(e.target.checked)} />
        </label>
        <label className="flex min-h-12 items-center justify-between gap-3 text-sm text-ink">
          {t("m.asca_shareout_mm")}
          <input type="checkbox" className="h-5 w-5 accent-[#3c4a99]" checked={method === "mobile_money"} onChange={(e) => setMethod(e.target.checked ? "mobile_money" : "cash")} />
        </label>
        {method === "mobile_money" ? (
          <>
            <ProviderChoices providers={payoutProviders} selected={payoutProvider} onSelect={setPayoutKey} loading={payoutRes.loading} error={payoutRes.error} />
            {(overview?.accounts ?? []).map((a) => (
              <label key={a.userId} className="block text-sm font-medium text-ink">
                {labelFor(a.userId)} · {money_(a.balance)}
                <input className="m-input mt-1.5" type="tel" placeholder={collect.dial} value={phones[a.userId ?? ""] ?? ""} onChange={(e) => setPhones((p) => ({ ...p, [a.userId ?? ""]: e.target.value.replace(/[^\d+]/g, "") }))} />
              </label>
            ))}
          </>
        ) : null}
      </>
    );
  }

  return (
    <section className="m-card space-y-3 p-4">
      <h2 className="text-base font-semibold text-ink">{t("m.asca_fund_title")}</h2>
      <dl className="grid grid-cols-2 gap-2">
        {(
          [
            [t("m.asca_stat_total"), money_(overview?.fundTotal)],
            [t("m.asca_stat_available"), money_(overview?.fundAvailable)],
            [t("m.asca_stat_social"), money_(overview?.socialFundTotal)],
            [t("m.asca_stat_shares"), String(overview?.totalShares ?? "—")],
          ] as const
        ).map(([label, v]) => (
          <div key={label} className="rounded-xl bg-[var(--surface-variant)] px-3 py-2.5">
            <dt className="text-[11px] text-ink-mute">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      {loading && !overview ? <p className="text-xs text-ink-mute">{t("common.loading")}</p> : null}
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      {active && isMember ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => open({ kind: "deposit" })} className="min-h-12 flex-1 rounded-full bg-brand-500 text-sm font-semibold text-white">
            {t("m.asca_deposit")}
          </button>
          <button type="button" disabled={busy} onClick={() => open({ kind: "loan" })} className={`${TONAL} flex-1`}>
            {t("m.asca_request_loan")}
          </button>
        </div>
      ) : null}
      {active && isAdmin ? (
        <div className="flex flex-wrap justify-center gap-2">
          {overview?.settings?.allowWelfare !== false ? (
            <button type="button" disabled={busy} onClick={() => open({ kind: "welfare" })} className={LINK}>
              {t("m.asca_welfare_action")}
            </button>
          ) : null}
          <button type="button" disabled={busy} onClick={() => open({ kind: "close" })} className={LINK}>
            {t("m.asca_close_cycle_action")}
          </button>
        </div>
      ) : null}

      {loans.length > 0 ? (
        <div className="border-t border-[var(--outline-variant)] pt-3">
          <h3 className="text-sm font-semibold text-ink">{t("m.asca_loans_title")}</h3>
          <ul className="divide-y divide-[var(--outline-variant)]">
            {loans.map((loan) => {
              const can = loanActions(loan, isAdmin, userId);
              const status = loan.status?.toLowerCase() ?? "";
              return (
                <li key={loan.id} className="py-2">
                  <p className="text-sm text-ink">
                    {t("m.asca_loan_line", {
                      a: labelFor(loan.borrowerUserId),
                      b: t(`m.asca_loan_status_${status}`),
                      c: (loan.amountOwed ?? loan.principal ?? 0).toLocaleString(),
                      d: currency,
                    })}
                    {loan.penaltyAccrued ? ` ${t("m.asca_loan_penalty", { a: loan.penaltyAccrued.toLocaleString() })}` : ""}
                  </p>
                  {status === "approved" && loan.payoutId ? (
                    <p className="text-xs text-ink-mute">{t("m.asca_loan_payout_pending")}</p>
                  ) : null}
                  <div className="flex flex-wrap">
                    {can.decide ? (
                      <>
                        <button type="button" disabled={busy} className={LINK} onClick={() => void send(`/loans/${loan.id}/decide`, { approve: true }, t("m.asca_loan_status_approved"))}>
                          {t("m.asca_loan_approve")}
                        </button>
                        <button type="button" disabled={busy} className={LINK} onClick={() => void send(`/loans/${loan.id}/decide`, { approve: false }, t("m.asca_loan_status_rejected"))}>
                          {t("m.asca_loan_reject")}
                        </button>
                      </>
                    ) : null}
                    {can.disburse ? (
                      <button type="button" disabled={busy} className={LINK} onClick={() => open({ kind: "disburse", loan })}>
                        {t("m.asca_loan_disburse")}
                      </button>
                    ) : null}
                    {can.repay ? (
                      <button type="button" disabled={busy} className={LINK} onClick={() => open({ kind: "repay", loan })}>
                        {t("m.asca_repay")}
                      </button>
                    ) : null}
                    {can.markDefault ? (
                      <button
                        type="button"
                        disabled={busy}
                        className="min-h-11 px-2 text-sm font-semibold text-[#c0392b]"
                        onClick={() => {
                          if (window.confirm(`${t("m.asca_mark_default")} ?`)) {
                            void send(`/loans/${loan.id}/default`, undefined, t("m.asca_loan_status_defaulted"));
                          }
                        }}
                      >
                        {t("m.asca_mark_default")}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <BottomSheet allScreens open={!!sheet} onClose={() => !busy && setSheet(null)} title={sheet ? title[sheet.kind] : ""}>
        <form noValidate onChange={() => setFormError(null)} className="max-h-[70dvh] space-y-3 overflow-y-auto px-1 pb-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {fields}
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <button type="submit" disabled={busy} className={SUBMIT}>
            {busy ? t("common.loading") : t("common.confirm")}
          </button>
        </form>
      </BottomSheet>

      {tracked ? (
        <MmTracker
          payment={tracked}
          confirmLabel="m.social_success_continue"
          successMessage="m.pay_success_title"
          onDone={() => { setTracked(null); onChanged(); }}
          onRetry={() => setTracked(null)}
        />
      ) : null}
    </section>
  );
}
