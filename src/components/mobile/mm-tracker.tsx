"use client";

import { useEffect, useState } from "react";
import { bffFetch } from "@/lib/bff-fetch";
import { useI18n } from "@/lib/i18n/context";
import { haptic } from "@/lib/native";

export type TrackedPayment = {
  transactionId: string;
  status?: string;
  userInstruction?: string;
  providerReference?: string;
};

const POLL_MS = 3000;
const MAX_ATTEMPTS = 40;
const FINAL = new Set(["success", "failed", "cancelled"]);

/**
 * `MobileMoneyTrackerDialog` : suit la transaction (40 essais, un toutes les
 * 3 s). Fermer n'annule rien chez l'opérateur, seul le suivi s'arrête.
 */
export function MmTracker({
  payment,
  onDone,
  onRetry,
  confirmLabel,
  successMessage,
}: {
  payment: TrackedPayment;
  /** Paiement confirmé, ou suivi abandonné. */
  onDone: () => void;
  /** Échec ou délai dépassé : revenir au formulaire. */
  onRetry: () => void;
  /** Clés de traduction propres à l'écran (défaut : cotisation). */
  confirmLabel?: string;
  successMessage?: string;
}) {
  const { t } = useI18n();
  const [tx, setTx] = useState(payment);
  const [timedOut, setTimedOut] = useState(false);
  const status = tx.status?.toLowerCase() ?? "pending";
  const final = FINAL.has(status);

  useEffect(() => {
    if (final) return;
    let stopped = false;
    let attempts = 0;
    let timer: number;
    const poll = async () => {
      attempts++;
      try {
        const next = await bffFetch<Partial<TrackedPayment>>(
          `/mobile-money/${payment.transactionId}/refresh`,
          { method: "POST" },
        );
        if (stopped) return;
        setTx((current) => ({
          ...current,
          ...next,
          transactionId: payment.transactionId,
        }));
        if (FINAL.has(next.status?.toLowerCase() ?? "")) return;
      } catch {
        /* réseau instable : nouvel essai */
      }
      if (stopped) return;
      if (attempts >= MAX_ATTEMPTS) setTimedOut(true);
      else timer = window.setTimeout(poll, POLL_MS);
    };
    timer = window.setTimeout(poll, POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [final, payment.transactionId]);

  const success = status === "success";
  const failure = status === "failed" || status === "cancelled" || timedOut;
  const kind = success
    ? "success"
    : failure
      ? timedOut && !final
        ? "timeout"
        : "failure"
      : "pending";

  useEffect(() => {
    if (success) haptic("success");
    else if (failure) haptic("error");
  }, [success, failure]);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 px-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mm-tracker-title"
        className="w-full max-w-sm rounded-[20px] bg-surface p-5 text-center"
      >
        <span
          aria-hidden
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-3xl text-white ${
            success ? "bg-brand-500" : failure ? "bg-[#546e8a]" : "bg-[#d4a017]"
          }`}
        >
          {success ? "✓" : failure ? "!" : "⏳"}
        </span>
        <h2 id="mm-tracker-title" className="mt-3 text-base font-semibold text-ink">
          {t(`m.momo_tracker_${kind}_title`)}
        </h2>
        <p className="mt-2 text-sm text-ink-mute" role="status">
          {kind === "pending"
            ? tx.userInstruction || t("m.momo_tracker_pending_message")
            : t(
                success && successMessage
                  ? successMessage
                  : `m.momo_tracker_${kind}_message`,
              )}
        </p>
        {kind === "pending" ? (
          <p className="mt-4 flex items-center justify-center gap-2.5 text-sm font-semibold text-ink-mute">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#d4a017] border-t-transparent" />
            {t("m.momo_tracker_following")}
          </p>
        ) : null}
        {tx.providerReference ? (
          <p className="mt-3 break-all text-xs text-ink-faint">
            {t("m.momo_tracker_reference", { a: tx.providerReference })}
          </p>
        ) : null}
        <button
          type="button"
          autoFocus
          onClick={failure ? onRetry : onDone}
          className={`mt-5 min-h-12 w-full rounded-[14px] text-sm font-semibold ${
            kind === "pending"
              ? "text-ink-mute"
              : failure
                ? "bg-[#546e8a] text-white"
                : "bg-brand-500 text-white"
          }`}
        >
          {t(
            success
              ? (confirmLabel ?? "m.momo_tracker_confirm")
              : failure
                ? "m.momo_tracker_close"
                : "m.momo_tracker_cancel",
          )}
        </button>
      </div>
    </div>
  );
}
