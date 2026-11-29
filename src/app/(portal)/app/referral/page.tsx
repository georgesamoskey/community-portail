"use client";

/** `ReferralScreen` (app Android). */

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useBff } from "@/lib/use-bff";
import { bffFetch } from "@/lib/bff-fetch";
import {
  africaNativeShare,
  copyToClipboard,
  resolveInviteShare,
} from "@/lib/africa-share";
import { pushToast } from "@/components/native-ux";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { CardSkeletons, SectionHeader } from "@/components/mobile/material";
import { Icon } from "@/components/mobile/settings";
import { MButton, buttonClass } from "@/components/mobile/form";
import { Notice, isUncertain } from "@/components/mobile/mm-form";

type Circle = {
  code?: string;
  registerUrl?: string;
  portalUrl?: string;
  acceptedCount?: number;
  activatedCount?: number;
  tier?: string;
  shareRate?: number;
  funnel?: {
    landingHits?: number;
    registeredCount?: number;
    conversionPct?: number;
    activationPct?: number;
  };
  share?: { text?: string; url?: string; whatsappUrl?: string; smsUrl?: string };
  wallet?: {
    wallets?: { currency: string; balance: number; cotisationCredit: number }[];
  };
  rules?: { earnWindowDays?: number };
};

const TIERS: Record<string, string> = {
  super_ambassadeur: "m.referral_tier_super",
  ambassadeur: "m.referral_tier_ambassador",
  parrain: "m.referral_tier_parrain",
};

const amount = (value: number) =>
  Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function ReferralPage() {
  const { t } = useI18n();
  const circle = useBff<Circle>("/referral/me/cercle");
  const [origin, setOrigin] = useState("");
  const [redeeming, setRedeeming] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const lock = useRef(false);
  useEffect(() => setOrigin(window.location.origin), []);

  const data = circle.data;
  const code = data?.code ?? "";
  const link =
    data?.registerUrl ||
    data?.share?.url ||
    data?.portalUrl ||
    (code && origin ? `${origin}/register?ref=${encodeURIComponent(code)}` : "");
  const share = resolveInviteShare({
    apiShare: data?.share,
    inviteLink: link,
    body: [t("m.referral_share_default"), code].filter(Boolean).join(" "),
  });

  const copy = async (text: string) => {
    const ok = await copyToClipboard(text);
    pushToast(t(ok ? "viral.copied" : "viral.copyFailed"), ok ? "ok" : "warn");
  };

  const shareAll = async () => {
    const result = await africaNativeShare({
      title: "Akiba One",
      text: share.full,
      url: share.full.includes(share.inviteLink) ? "" : share.inviteLink,
    });
    if (result === "copied") pushToast(t("viral.copiedMessage"), "ok");
  };

  const redeem = async (currency: string) => {
    if (lock.current) return;
    lock.current = true;
    setRedeeming(currency);
    setMessage(null);
    try {
      await bffFetch("/referral/me/redeem-credit", {
        method: "POST",
        body: JSON.stringify({ currency }),
      });
      setMessage({ tone: "ok", text: t("common.success") });
    } catch (e) {
      // Sans réponse, la conversion a peut-être eu lieu : le solde fait foi.
      setMessage({
        tone: "error",
        text: isUncertain(e) ? t("m.payment_unconfirmed") : (e as Error).message,
      });
    } finally {
      await circle.refresh();
      lock.current = false;
      setRedeeming(null);
    }
  };

  const wallets = data?.wallet?.wallets ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar title={t("m.referral_title")} back="/app/profile" />

      {circle.loading ? <CardSkeletons n={2} /> : null}
      {circle.error ? (
        <>
          <Notice tone="error">{circle.error}</Notice>
          <MButton variant="outlined" className="w-full" onClick={() => void circle.refresh()}>
            {t("m.retry")}
          </MButton>
        </>
      ) : null}

      {data ? (
        <>
          <div className="flex items-center gap-2 pt-1">
            <h2 className="min-w-0 flex-1 break-all px-1 text-2xl font-bold text-ink">
              {t("m.referral_code_label", { a: code || "—" })}
            </h2>
            <button
              type="button"
              aria-label={t("m.referral_copy_code")}
              disabled={!code}
              onClick={() => void copy(code)}
              className="inline-flex h-12 w-12 items-center justify-center rounded-full text-brand-600"
            >
              <Icon name="paste" />
            </button>
          </div>
          <div className="space-y-0.5 px-1 text-sm text-ink">
            <p className="font-semibold">
              {t("m.referral_tier_label", {
                a: data.tier ? (TIERS[data.tier] ? t(TIERS[data.tier]) : data.tier) : "—",
              })}
            </p>
            {data.shareRate != null ? (
              <p className="text-xs text-ink-mute">
                {t("m.referral_share_rate", { a: Math.round(data.shareRate * 100) })}
              </p>
            ) : null}
            <p>{t("m.referral_accepted", { a: data.acceptedCount ?? 0 })}</p>
            <p>{t("m.referral_activated", { a: data.activatedCount ?? 0 })}</p>
            {data.funnel ? (
              <p className="text-xs text-ink-mute">
                {t("m.referral_funnel", {
                  a: data.funnel.landingHits ?? 0,
                  b: data.funnel.registeredCount ?? 0,
                  c: Number(data.funnel.conversionPct ?? 0).toFixed(1),
                })}
              </p>
            ) : null}
            {(data.funnel?.activationPct ?? 0) > 0 ? (
              <p className="text-xs text-ink-mute">
                {t("m.referral_activation_pct", {
                  a: Number(data.funnel!.activationPct).toFixed(1),
                })}
              </p>
            ) : null}
          </div>

          <div className="space-y-2 pt-2">
            <MButton className="w-full" disabled={!share.full} onClick={() => void shareAll()}>
              {t("m.referral_share")}
            </MButton>
            <MButton variant="outlined" className="w-full" disabled={!share.inviteLink} onClick={() => void copy(share.inviteLink)}>
              {t("m.referral_copy_link")}
            </MButton>
            {share.inviteLink ? (
              <a href={share.whatsapp} target="_blank" rel="noreferrer" className={`${buttonClass("outlined")} w-full`}>
                {t("m.referral_whatsapp")}
              </a>
            ) : null}
          </div>

          {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

          {wallets.length > 0 ? (
            <>
              <SectionHeader title={t("m.referral_wallets_title")} />
              {wallets.map((w) => (
                <div key={w.currency} className="m-card space-y-2 p-4">
                  <p className="text-sm text-ink">
                    {t("m.referral_wallet_line", {
                      a: w.currency,
                      b: amount(w.balance),
                      c: amount(w.cotisationCredit),
                    })}
                  </p>
                  {w.balance > 0 ? (
                    <MButton variant="outlined" className="w-full" disabled={redeeming != null} onClick={() => void redeem(w.currency)}>
                      {redeeming === w.currency ? t("common.loading") : t("m.referral_redeem_credit")}
                    </MButton>
                  ) : null}
                </div>
              ))}
            </>
          ) : null}

          {data.rules?.earnWindowDays != null ? (
            <p className="px-1 text-xs text-ink-mute">
              {t("m.referral_rules", { a: data.rules.earnWindowDays })}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
