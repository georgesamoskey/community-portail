"use client";

/**
 * `DeclareCotisationScreen` (app Android).
 *
 * Un envoi en ligne resté sans réponse n'est jamais mis en file : il serait
 * rejoué et pourrait débiter deux fois. La file ne reçoit que ce qui est
 * saisi hors ligne.
 */

import { useEffect, useRef, useState } from "react";
import { bffApi } from "@/lib/bff";
import { bffFetch, BffError } from "@/lib/bff-fetch";
import {
  amountError,
  amountLimits,
  isValidPhone,
  MAX_PROOF_BYTES,
  splitPhone,
} from "@/lib/cotisation-form";
import { useI18n } from "@/lib/i18n/context";
import {
  displayCurrency,
  marketDial,
  providerLabel,
  providerOptionKey,
  providerSlug,
  providersPath,
  railSlug,
  type MmProvider,
} from "@/lib/mm-market";
import { useOffline } from "@/lib/offline/context";
import { normalizeList } from "@/lib/portal-api";
import { markChecklist } from "@/lib/retention";
import { useBff } from "@/lib/use-bff";
import { useMarketCountry } from "@/lib/use-market-country";
import { money } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { haptic } from "@/lib/native";
import { markPushMoment } from "@/components/push-prompt";
import { IconPayments } from "./material";
import {
  Choice,
  FeeCard,
  isUncertain,
  Notice,
  PhoneField,
  ProviderChoices,
  type Fee,
} from "./mm-form";
import { MmTracker, type TrackedPayment } from "./mm-tracker";
import { TopAppBar } from "./top-app-bar";

type Pot = {
  title?: string;
  status?: string;
  currency?: string;
  country?: string;
  deadline?: string;
  settings?: {
    allOrNothing?: boolean;
    minCotisation?: number;
    maxCotisation?: number;
  };
};

type Method = "mobile_money" | "cash";


export function CotisationScreen({
  contributionId,
  pot,
  onClose,
}: {
  contributionId: string;
  pot: Pot;
  /** `sent` : quelque chose est parti, le détail doit se recharger. */
  onClose: (sent: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const offline = useOffline();
  const market = useMarketCountry(pot.country);
  const country = market.country || pot.country || "";
  const currency = displayCurrency(pot.currency, pot.country);
  const limits = amountLimits(pot.settings);

  const me = useBff<{ id?: string; phone?: string; phoneNumber?: string }>(
    "/users/me",
  );
  const providersRes = useBff<unknown>(
    country ? providersPath(country, "collection") : null,
  );
  const providers = normalizeList<MmProvider>(providersRes.data, [
    "items",
    "providers",
    "data",
  ]);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Method>("mobile_money");
  const [providerKey, setProviderKey] = useState("");
  const [dial, setDial] = useState("");
  const [local, setLocal] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [fee, setFee] = useState<Fee | null>(null);
  const [busy, setBusy] = useState(false);
  const [tracked, setTracked] = useState<TrackedPayment | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [mayHaveBeenSent, setMayHaveBeenSent] = useState(false);
  const sending = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "center" });
  }, [error]);

  const value = limits.fixed ?? Number(amount);
  const provider =
    providers.find((p) => providerOptionKey(p) === providerKey) ?? providers[0];
  const activeDial = dial || (country ? `+${marketDial(country).replace("+", "")}` : "+");

  // Numéro du profil, tant que rien n'a été saisi.
  const profilePhone = me.data?.phone ?? me.data?.phoneNumber ?? "";
  useEffect(() => {
    if (!profilePhone || local) return;
    const next = splitPhone(profilePhone, activeDial);
    setDial(next.dial);
    setLocal(next.local);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profilePhone]);

  useEffect(() => {
    if (!proof || !proof.type.startsWith("image/")) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(proof);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [proof]);

  // Aperçu des frais, silencieux en cas d'échec (le serveur recalcule).
  useEffect(() => {
    setFee(null);
    if (!(value > 0)) return;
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

  const active = !pot.status || pot.status.toLowerCase() === "active";
  const expired = !!pot.deadline && Date.parse(pot.deadline) < Date.now();

  const finished = (message: string) => {
    markChecklist("paid_or_cotised");
    haptic("success");
    setSuccess(message);
  };

  const send = async () => {
    if (method === "mobile_money") {
      const phone = `${activeDial}${local}`;
      const rail = railSlug(providerOptionKey(provider!));
      const label = providerLabel(provider!);
      const text = notes.trim() || `${label} · ${phone}`.slice(0, 160);
      if (!offline.online) {
        await offline.enqueueCotisation({
          contributionId,
          montant: value,
          paymentMethod: method,
          notes: text,
          mobileMoney: { provider: rail, payerPhone: phone, amount: value },
        });
        finished(t("pwa.queuedMm"));
        return;
      }
      // Échec ici : rien n'est parti, le message ne doit pas dire le contraire.
      const payerUserId =
        me.data?.id ??
        (await bffFetch<{ id?: string }>("/users/me").catch(() => null))?.id;
      if (!payerUserId) throw new Error(t("m.declare_error_generic"));
      const res = await bffFetch<Partial<TrackedPayment>>(
        `/contributions/${contributionId}/mobile-money/pay`,
        {
          method: "POST",
          body: JSON.stringify({
            payerUserId,
            amount: value,
            provider: rail,
            payerPhone: phone,
            notes: text,
          }),
        },
      );
      markChecklist("paid_or_cotised");
      markPushMoment("pay");
      if (res.transactionId) {
        setTracked({ ...res, transactionId: res.transactionId });
      } else {
        finished(res.userInstruction || t("m.declare_success_message"));
      }
      return;
    }

    const body = {
      contributionId,
      montant: value,
      paymentMethod: method,
      paymentReference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    if (!offline.online) {
      if (proof) throw new Error(t("m.proof_needs_network"));
      await offline.enqueueCotisation(body);
      finished(t("pwa.queuedOk"));
      return;
    }
    if (proof) {
      const form = new FormData();
      for (const [k, v] of Object.entries(body)) {
        if (v !== undefined) form.append(k, String(v));
      }
      form.append("proof", proof);
      const res = await fetch(bffApi("/cotisations/with-proof"), {
        method: "POST",
        credentials: "include",
        body: form,
      });
      if (!res.ok) {
        const detail = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new BffError(
          detail?.message ?? t("m.declare_error_generic"),
          res.status,
          "",
        );
      }
    } else {
      await bffFetch("/cotisations", {
        method: "POST",
        body: JSON.stringify(body),
      });
    }
    finished(t("m.declare_success_message"));
  };

  const submit = async () => {
    setError(null);
    setPhoneError(null);
    const problem = amountError(value, limits);
    if (problem) {
      haptic("error");
      setError(
        t(`m.declare_amount_${problem}`, {
          a: money(problem === "too_high" ? limits.max : limits.min, currency),
        }),
      );
      return;
    }
    if (method === "mobile_money") {
      if (!isValidPhone(activeDial, local)) {
        haptic("error");
        setPhoneError(t(local ? "m.momo_phone_invalid" : "m.momo_phone_required"));
        document.getElementById("mm-phone")?.focus();
        return;
      }
      if (!provider || !providerSlug(provider)) {
        setError(t("payments.noProviders"));
        return;
      }
    }
    // Verrou immédiat : deux touches rapprochées ne font qu'un envoi.
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await send();
    } catch (e) {
      haptic("error");
      // `fetch` interrompu, délai ou passerelle : le serveur a pu recevoir.
      const unknown = isUncertain(e);
      setMayHaveBeenSent(unknown);
      setError(
        unknown
          ? t("m.payment_unconfirmed")
          : (e as Error).message || t("m.declare_error_generic"),
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const title = t("m.declare_cotisation");

  if (success) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <TopAppBar title={title} onBack={() => onClose(true)} />
        <div className="flex flex-col items-center gap-3 px-4 py-10 text-center" role="status">
          <span aria-hidden className="flex h-20 w-20 items-center justify-center rounded-full bg-[#27ae60] text-4xl text-white">
            ✓
          </span>
          <h2 className="text-xl font-bold text-ink">
            {t("m.social_success_cotisation_title")}
          </h2>
          <p className="text-sm text-ink-mute">{success}</p>
          <p className="m-card mt-2 flex w-full justify-between p-4 text-sm">
            <span className="text-ink-mute">{t("m.success_detail_amount")}</span>
            <span className="font-semibold text-ink">{money(value, currency)}</span>
          </p>
          <button type="button" onClick={() => onClose(true)} className="mt-3 min-h-[3.25rem] w-full rounded-[14px] bg-brand-500 text-sm font-semibold text-white">
            {t("m.social_success_continue")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopAppBar title={title} onBack={() => onClose(mayHaveBeenSent)} />

      {!active ? <Notice tone="error">{t("m.contribution_not_active")}</Notice> : null}
      {expired ? <Notice tone="warn">{t("m.contribution_deadline_passed")}</Notice> : null}

      {active && !expired ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="flex items-center gap-3 rounded-2xl bg-[var(--primary-container)] p-4 text-[color:var(--on-primary-container)]">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-500/20">
              <IconPayments className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">
                {pot.title ?? t("m.declare_default_title")}
              </h2>
              <p className="text-xs opacity-85">{t("m.declare_subtitle")}</p>
            </div>
          </div>
          {pot.settings?.allOrNothing ? (
            <Notice tone="warn">{t("pots.allOrNothingPay")}</Notice>
          ) : null}

          <div>
            <label htmlFor="amount" className="text-sm font-medium text-ink">
              {t("m.declare_amount_label")}
            </label>
            <div className="m-input mt-1.5 flex items-center gap-2 focus-within:border-brand-500">
              <span className="font-bold">{currency}</span>
              <input
                id="amount"
                className="min-w-0 flex-1 bg-transparent text-lg font-semibold tabular-nums outline-none"
                inputMode="numeric"
                autoComplete="off"
                readOnly={limits.fixed != null}
                value={value > 0 ? value.toLocaleString(locale) : ""}
                onChange={(e) =>
                  setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))
                }
              />
            </div>
            <p className="mt-1 px-1 text-xs text-ink-mute">
              {t("m.declare_amount_limits", {
                a: money(limits.min, currency),
                b: money(limits.max, currency),
              })}
            </p>
          </div>

          <FeeCard fee={fee} currency={currency} />

          <div role="radiogroup" aria-label={t("m.declare_method_section")} className="space-y-2">
            <p className="text-sm font-medium text-ink">{t("m.declare_method_section")}</p>
            <Choice
              selected={method === "mobile_money"}
              onClick={() => setMethod("mobile_money")}
              title={t("m.mobile_money")}
              subtitle={t("m.mobile_money_subtitle")}
            />
            <Choice
              selected={method === "cash"}
              onClick={() => setMethod("cash")}
              title={t("m.cash")}
              subtitle={t("m.cash_subtitle")}
            />
          </div>

          {method === "mobile_money" ? (
            <>
              <ProviderChoices
                providers={providers}
                selected={provider}
                onSelect={setProviderKey}
                loading={providersRes.loading}
                error={providersRes.error}
              />
              <PhoneField
                dial={activeDial}
                local={local}
                error={phoneError}
                onChange={(next) => {
                  setDial(next.dial);
                  setLocal(next.local);
                  setPhoneError(null);
                }}
              />
            </>
          ) : (
            <>
              <label className="block text-sm font-medium text-ink">
                {t("m.declare_reference_label")}
                <input className="m-input mt-1.5" value={reference} onChange={(e) => setReference(e.target.value)} />
              </label>
              <div className="space-y-2">
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt={t("m.declare_proof_attached")} className="h-44 w-full rounded-xl object-cover" />
                ) : proof ? (
                  <p className="text-sm text-ink">{proof.name}</p>
                ) : null}
                <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl text-sm font-semibold text-brand-500 focus-within:outline focus-within:outline-2">
                  {t(proof ? "m.declare_proof_change" : "m.declare_proof_add")}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      if (file.size > MAX_PROOF_BYTES) {
                        setError(t("m.declare_proof_too_large"));
                        return;
                      }
                      setError(null);
                      setProof(file);
                    }}
                  />
                </label>
                {proof ? (
                  <button type="button" onClick={() => setProof(null)} className="min-h-12 w-full text-sm font-semibold text-[#c0392b]">
                    {t("m.declare_proof_remove")}
                  </button>
                ) : null}
              </div>
            </>
          )}

          <label className="block text-sm font-medium text-ink">
            {t("m.declare_notes_label")}
            <textarea className="m-input mt-1.5" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>

          <div ref={errorRef}>
            {error ? <Notice tone="error">{error}</Notice> : null}
          </div>
          {mayHaveBeenSent ? (
            <button type="button" onClick={() => onClose(true)} className="min-h-12 w-full text-sm font-semibold text-brand-500">
              {t("pwa.failedCheck")}
            </button>
          ) : null}

          <button
            type="submit"
            disabled={busy || !(value > 0)}
            className="native-pressable flex min-h-[3.375rem] w-full items-center justify-center gap-2 rounded-[14px] bg-brand-500 text-base font-medium text-white disabled:opacity-40"
          >
            {busy ? (
              <span aria-label={t("common.loading")} className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <>
                <IconPayments />
                {value > 0
                  ? t("m.declare_payment_with_amount", { a: money(value, currency) })
                  : t("m.declare_payment")}
              </>
            )}
          </button>
        </form>
      ) : null}

      {tracked ? (
        <MmTracker
          payment={tracked}
          onDone={() => onClose(true)}
          onRetry={() => setTracked(null)}
        />
      ) : null}
    </div>
  );
}
