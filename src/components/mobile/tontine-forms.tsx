"use client";

/** `CreateTontineScreen` et `JoinTontineByCodeScreen` (app Android). */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { bffFetch } from "@/lib/bff-fetch";
import { useI18n } from "@/lib/i18n/context";
import { marketCurrencies } from "@/lib/mm-market";
import { extractInviteFromText } from "@/lib/native";
import { markChecklist } from "@/lib/retention";
import {
  CODE_LENGTH,
  createTontineError,
  FREQUENCIES,
  normalizeJoinCode,
} from "@/lib/tontine";
import { useMarketCountry } from "@/lib/use-market-country";
import { cx } from "@/lib/cx";
import { QrScanner } from "@/components/native-plus";
import { isUncertain, Notice } from "./mm-form";
import { TopAppBar } from "./top-app-bar";

const SUBMIT =
  "native-pressable min-h-[3.375rem] w-full rounded-[14px] bg-brand-500 text-sm font-semibold text-white disabled:opacity-40";

function Chip({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        "min-h-10 rounded-lg border px-3.5 text-sm font-medium",
        on ? "border-transparent bg-brand-50 text-brand-600" : "border-[var(--outline-variant)] text-ink-soft",
      )}
    >
      {label}
    </button>
  );
}

/** Verrou d'envoi et message d'erreur, sans rejouer un envoi incertain. */
function useSubmit() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const run = async (task: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(isUncertain(e) ? t("m.payment_unconfirmed") : (e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

export function CreateTontineForm({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const market = useMarketCountry();
  const currencies = marketCurrencies(market.country);
  const [picked, setCurrency] = useState("");
  const currency = currencies.includes(picked) ? picked : (currencies[0] ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("rosca");
  const [amount, setAmount] = useState("");
  const [seats, setSeats] = useState("10");
  const [frequency, setFrequency] = useState("monthly");
  const [createdId, setCreatedId] = useState<string | null>(null);
  const { busy, error, setError, run } = useSubmit();

  const submit = () => {
    const input = { title, amount: Number(amount), seats: Number(seats) };
    const problem = createTontineError(input);
    if (problem) {
      setError(t(`m.${problem}`));
      return;
    }
    void run(async () => {
      const res = await bffFetch<{ id?: string }>("/tontines", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || title.trim(),
          contributionAmount: input.amount,
          seats: input.seats,
          frequency,
          currency,
          country: market.country || undefined,
          type,
        }),
      });
      setCreatedId(res.id ?? "");
    });
  };

  if (createdId !== null) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <TopAppBar title={t("m.create_tontine_title")} onBack={onClose} />
        <div role="status" className="space-y-3 px-4 py-10 text-center">
          <h2 className="text-xl font-bold text-ink">{t("m.tontine_created_title")}</h2>
          <p className="text-sm text-ink-mute">{t("m.tontine_created_message")}</p>
          <button type="button" className={SUBMIT} onClick={() => (createdId ? router.push(`/app/tontines/${createdId}`) : onClose())}>
            {t("m.tontine_created_open")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopAppBar title={t("m.create_tontine_title")} onBack={onClose} />
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <p className="text-sm text-ink-mute">{t("m.tontines_empty_state_desc")}</p>
        {currencies.length > 1 ? (
          <div className="flex gap-2">
            {currencies.map((c) => (
              <Chip key={c} on={c === currency} onClick={() => setCurrency(c)} label={c} />
            ))}
          </div>
        ) : null}
        <p className="text-xs text-ink-mute">{t("m.create_country_hint", { a: currency })}</p>
        <label className="block text-sm font-medium text-ink">
          {t("m.tontine_field_title")}
          <input className="m-input mt-1.5" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block text-sm font-medium text-ink">
          {t("m.tontine_field_description")}
          <textarea className="m-input mt-1.5" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <fieldset>
          <p className="pb-2 text-sm font-medium text-ink">{t("m.tontine_type_label")}</p>
          <div className="flex gap-2">
            <Chip on={type === "rosca"} onClick={() => setType("rosca")} label="ROSCA" />
            <Chip on={type === "asca"} onClick={() => setType("asca")} label="ASCA" />
          </div>
        </fieldset>
        <label className="block text-sm font-medium text-ink">
          {t("m.tontine_field_amount_hint", { a: currency })}
          <input className="m-input mt-1.5" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
        </label>
        <label className="block text-sm font-medium text-ink">
          {t("m.tontine_field_seats_hint")}
          <input className="m-input mt-1.5" inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value.replace(/\D/g, "").slice(0, 2))} />
        </label>
        <div>
          <p className="pb-2 text-sm font-medium text-ink">{t("m.tontine_field_frequency")}</p>
          <div className="flex flex-wrap gap-2">
            {FREQUENCIES.map((f) => (
              <Chip key={f} on={f === frequency} onClick={() => setFrequency(f)} label={t(`m.tontine_frequency_${f}`)} />
            ))}
          </div>
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button type="submit" className={SUBMIT} disabled={busy || !currency}>
          {busy ? t("common.loading") : t("m.tontine_submit_create")}
        </button>
      </form>
    </div>
  );
}

export function JoinTontineForm({
  initialCode = "",
  onClose,
}: {
  initialCode?: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [code, setCode] = useState(normalizeJoinCode(initialCode));
  const [scanning, setScanning] = useState(false);
  const [canScan, setCanScan] = useState(false);
  const { busy, error, setError, run } = useSubmit();

  // Le décodage QR du navigateur manque notamment sur iPhone.
  useEffect(() => setCanScan("BarcodeDetector" in window), []);

  const join = () =>
    void run(async () => {
      const res = await bffFetch<{ id?: string; tontineId?: string }>(
        "/tontines/join-by-code",
        { method: "POST", body: JSON.stringify({ code }) },
      );
      markChecklist("opened_tontine");
      const id = res.tontineId ?? res.id;
      if (id) router.push(`/app/tontines/${id}`);
      else onClose();
    });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopAppBar title={t("m.tontine_join_code_title")} onBack={onClose} />
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (code.length === CODE_LENGTH) join(); }}>
        <p className="text-sm text-ink-mute">{t("m.tontine_join_code_help")}</p>
        <label className="block text-sm font-medium text-ink">
          {t("m.tontine_join_code_field_label")}
          <input
            className="m-input mt-1.5 text-center font-mono !text-2xl uppercase tracking-[0.3em]"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder={t("m.tontine_join_code_placeholder")}
            value={code}
            onChange={(e) => setCode(normalizeJoinCode(e.target.value))}
          />
        </label>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {canScan ? (
          <button type="button" className="min-h-12 w-full rounded-[14px] border border-[var(--outline-variant)] text-sm font-semibold text-brand-500" onClick={() => setScanning(true)}>
            {t("m.scan_qr_cta")}
          </button>
        ) : null}
        <button type="submit" className={SUBMIT} disabled={busy || code.length !== CODE_LENGTH}>
          {busy ? t("common.loading") : t("m.tontine_join_code_submit")}
        </button>
      </form>
      <QrScanner
        open={scanning}
        onClose={() => setScanning(false)}
        onResult={(value) => {
          const found = normalizeJoinCode(extractInviteFromText(value) ?? value);
          if (found.length === CODE_LENGTH) setCode(found);
          else setError(t("m.scan_qr_invalid"));
        }}
      />
    </div>
  );
}
