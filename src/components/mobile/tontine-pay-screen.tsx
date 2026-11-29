"use client";

/** Paiement du tour en cours (`TontineDialog.Pay` sur Android). */

import { useEffect, useRef, useState } from "react";
import { bffFetch } from "@/lib/bff-fetch";
import { useI18n } from "@/lib/i18n/context";
import { providerOptionKey, railSlug } from "@/lib/mm-market";
import { haptic } from "@/lib/native";
import { markChecklist } from "@/lib/retention";
import { useMmForm } from "@/lib/use-mm-form";
import { money } from "@/lib/ui";
import { markPushMoment } from "@/components/push-prompt";
import { FeeCard, isUncertain, Notice, PhoneField, ProviderChoices, type Fee } from "./mm-form";
import { MmTracker, type TrackedPayment } from "./mm-tracker";
import { TopAppBar } from "./top-app-bar";

export function TontinePayScreen({
  tontineId,
  round,
  amount,
  currency,
  country,
  onClose,
}: {
  tontineId: string;
  round: number;
  amount: number;
  currency: string;
  country: string;
  onClose: (sent: boolean) => void;
}) {
  const { t } = useI18n();
  const form = useMmForm(country);
  const [fee, setFee] = useState<Fee | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [tracked, setTracked] = useState<TrackedPayment | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams({
      grossAmount: String(amount),
      currency,
      source: "tontine_contribution",
    });
    if (country) q.set("countryCode", country);
    bffFetch<Fee>(`/fees/preview?${q}`)
      .then((r) => {
        if (!cancelled && typeof r.netAmount === "number") setFee(r);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [amount, currency, country]);

  const pay = async () => {
    setError(null);
    if (!form.phoneValid) {
      form.setPhoneError(t(form.local ? "m.momo_phone_invalid" : "m.momo_phone_required"));
      return;
    }
    if (!form.provider) {
      setError(t("payments.noProviders"));
      return;
    }
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      // On ne paie que sa propre part : le payeur est l'utilisateur connecté.
      const payerUserId =
        form.me.data?.id ??
        (await bffFetch<{ id?: string }>("/users/me").catch(() => null))?.id;
      if (!payerUserId) throw new Error(t("m.declare_error_generic"));
      const res = await bffFetch<Partial<TrackedPayment>>(
        `/tontines/${tontineId}/rounds/${round}/contributions/mobile-money`,
        {
          method: "POST",
          body: JSON.stringify({
            payerUserId,
            provider: railSlug(providerOptionKey(form.provider)),
            payerPhone: form.phone,
          }),
        },
      );
      markChecklist("paid_or_cotised");
      markPushMoment("pay");
      haptic("success");
      if (res.transactionId) setTracked({ ...res, transactionId: res.transactionId });
      else setDone(res.userInstruction || t("m.social_success_tontine_pay_message"));
    } catch (e) {
      haptic("error");
      const unknown = isUncertain(e);
      setUncertain(unknown);
      setError(unknown ? t("m.payment_unconfirmed") : (e as Error).message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const title = t("m.tontine_detail_pay_dialog_title", { a: amount.toLocaleString(), b: currency });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopAppBar title={title} onBack={() => onClose(uncertain)} />
      {done ? (
        <div role="status" className="space-y-3 px-4 py-10 text-center">
          <h2 className="text-xl font-bold text-ink">{t("m.social_success_tontine_pay_title")}</h2>
          <p className="text-sm text-ink-mute">{done}</p>
          <button type="button" className="min-h-[3.25rem] w-full rounded-[14px] bg-brand-500 text-sm font-semibold text-white" onClick={() => onClose(true)}>
            {t("m.social_success_continue")}
          </button>
        </div>
      ) : (
        <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void pay(); }}>
          <p className="text-sm text-ink-mute">{t("m.tontine_detail_round_index", { a: round })}</p>
          <FeeCard fee={fee} currency={currency} />
          <ProviderChoices
            providers={form.providers}
            selected={form.provider}
            onSelect={form.setProviderKey}
            loading={form.providersRes.loading}
            error={form.providersRes.error}
          />
          <PhoneField dial={form.dial} local={form.local} error={form.phoneError} onChange={form.setPhone} />
          {error ? <Notice tone="error">{error}</Notice> : null}
          {uncertain ? (
            <button type="button" onClick={() => onClose(true)} className="min-h-12 w-full text-sm font-semibold text-brand-500">
              {t("pwa.failedCheck")}
            </button>
          ) : null}
          <button type="submit" disabled={busy} className="min-h-[3.375rem] w-full rounded-[14px] bg-brand-500 text-base font-medium text-white disabled:opacity-40">
            {busy ? t("common.loading") : `${t("m.tontine_detail_pay_confirm")} ${money(amount, currency)}`}
          </button>
        </form>
      )}
      {tracked ? (
        <MmTracker
          payment={tracked}
          confirmLabel="m.social_success_continue"
          successMessage="m.social_success_tontine_pay_message"
          onDone={() => onClose(true)}
          onRetry={() => setTracked(null)}
        />
      ) : null}
    </div>
  );
}
