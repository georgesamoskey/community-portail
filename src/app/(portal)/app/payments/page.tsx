"use client";

/** `MobilePayScreen` (app Android) : paiement Mobile Money libre. */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { bffFetch } from "@/lib/bff-fetch";
import { useI18n } from "@/lib/i18n/context";
import { COUNTRY_META } from "@/lib/i18n/config";
import { marketCurrencies, providerOptionKey, railSlug } from "@/lib/mm-market";
import { hasPermission, Permission } from "@/lib/portal-permissions";
import { useMarketCountry } from "@/lib/use-market-country";
import { useMmForm } from "@/lib/use-mm-form";
import { haptic } from "@/lib/native";
import { money } from "@/lib/ui";
import { CardSkeletons } from "@/components/mobile/material";
import {
  FeeCard,
  isUncertain,
  Notice,
  PhoneField,
  ProviderChoices,
  type Fee,
} from "@/components/mobile/mm-form";
import { MmTracker, type TrackedPayment } from "@/components/mobile/mm-tracker";
import { TopAppBar } from "@/components/mobile/top-app-bar";

export default function PaymentsPage() {
  const { t } = useI18n();
  const { data: session, status } = useSession();
  const canPay = hasPermission(session?.user?.roles, Permission.PORTAL_PAYMENTS);
  const market = useMarketCountry();
  const country = market.country;
  const meta = country ? COUNTRY_META[country] : null;
  const form = useMmForm(country);
  const [picked, setCurrency] = useState("");
  const currencies = marketCurrencies(country, form.provider);
  const currency = currencies.includes(picked) ? picked : (currencies[0] ?? "");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [fee, setFee] = useState<Fee | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracked, setTracked] = useState<TrackedPayment | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const sending = useRef(false);
  const value = Number(amount);

  useEffect(() => {
    setFee(null);
    if (!(value > 0) || !currency) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const q = new URLSearchParams({
        grossAmount: String(value),
        currency,
        source: "cotisation",
      });
      if (country) q.set("countryCode", country);
      bffFetch<Fee>(`/fees/preview?${q}`)
        .then((r) => {
          if (!cancelled && typeof r.netAmount === "number") setFee(r);
        })
        .catch(() => undefined);
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value, currency, country]);

  const pay = async () => {
    setError(null);
    if (!(value > 0)) {
      setError(t("m.declare_amount_invalid"));
      return;
    }
    if (!form.phoneValid) {
      form.setPhoneError(
        t(form.local ? "m.momo_phone_invalid" : "m.momo_phone_required"),
      );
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
      const res = await bffFetch<Partial<TrackedPayment> & { id?: string }>(
        "/mobile-money/initiate",
        {
          method: "POST",
          body: JSON.stringify({
            provider: railSlug(providerOptionKey(form.provider)),
            payerPhone: form.phone,
            amount: value,
            currency,
            description: description.trim() || t("payments.defaultDesc"),
          }),
        },
      );
      haptic("success");
      const transactionId = res.transactionId ?? res.id;
      if (transactionId) setTracked({ ...res, transactionId });
      else setDone(res.userInstruction || t("m.pay_success_message"));
    } catch (e) {
      haptic("error");
      setError(
        isUncertain(e) ? t("m.payment_unconfirmed") : (e as Error).message,
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const reset = () => {
    setTracked(null);
    setDone(null);
    setAmount("");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopAppBar title={t("m.pay_title")} back="/app" />
      {status === "loading" ? (
        <CardSkeletons />
      ) : !canPay ? (
        <div className="space-y-3 py-8 text-center">
          <p className="font-semibold text-ink">{t("payments.premium")}</p>
          <p className="text-sm text-ink-mute">{t("payments.premiumHint")}</p>
          <Link href="/app" className="inline-flex min-h-12 items-center font-semibold text-brand-500">
            {t("payments.backHome")}
          </Link>
        </div>
      ) : done ? (
        <div role="status" className="space-y-3 px-4 py-10 text-center">
          <h2 className="text-xl font-bold text-ink">{t("m.pay_success_title")}</h2>
          <p className="text-sm text-ink-mute">{done}</p>
          <p className="font-semibold text-ink">{money(value, currency)}</p>
          <button type="button" onClick={reset} className="min-h-[3.25rem] w-full rounded-[14px] bg-brand-500 text-sm font-semibold text-white">
            {t("common.close")}
          </button>
        </div>
      ) : (
        <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void pay(); }}>
          {meta ? (
            <p className="text-sm text-ink-mute">
              {t("m.create_country_locked", { a: meta.name, b: `+${meta.dial.replace("+", "")}` })}
            </p>
          ) : null}
          <label className="block text-sm font-medium text-ink">
            {t("m.pay_amount", { a: currency })}
            <input className="m-input mt-1.5" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))} />
          </label>
          {currencies.length > 1 ? (
            <select className="m-input" aria-label={t("payments.currency")} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          ) : null}
          <FeeCard fee={fee} currency={currency} />
          <ProviderChoices
            providers={form.providers}
            selected={form.provider}
            onSelect={form.setProviderKey}
            loading={form.providersRes.loading}
            error={form.providersRes.error}
          />
          <PhoneField dial={form.dial} local={form.local} error={form.phoneError} onChange={form.setPhone} />
          <label className="block text-sm font-medium text-ink">
            {t("m.parity_d_pay_description")}
            <input className="m-input mt-1.5" value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <button type="submit" disabled={busy || !(value > 0)} className="min-h-[3.375rem] w-full rounded-[14px] bg-brand-500 text-base font-medium text-white disabled:opacity-40">
            {busy ? t("common.loading") : t("m.pay_submit")}
          </button>
        </form>
      )}
      {tracked ? (
        <MmTracker
          payment={tracked}
          confirmLabel="m.social_success_continue"
          successMessage="m.pay_success_title"
          onDone={reset}
          onRetry={() => setTracked(null)}
        />
      ) : null}
    </div>
  );
}
