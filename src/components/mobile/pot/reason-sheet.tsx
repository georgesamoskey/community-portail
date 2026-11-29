"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { MButton } from "../form";
import { Notice } from "../mm-form";
import { Sheet } from "../tontine-round";

export type Ask = {
  title: string;
  message?: string;
  /** Demande un motif ; `min` caractères au moins. */
  reason?: { label: string; initial?: string; min: number };
  confirm: string;
  danger?: boolean;
  run: (reason: string) => Promise<string>;
};

/** Confirmation avant une action qui engage de l'argent ou ne s'annule pas. */
export function AskSheet({
  ask,
  busy,
  error,
  onClose,
}: {
  ask: Ask | null;
  busy: boolean;
  error?: string | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  useEffect(() => setReason(ask?.reason?.initial ?? ""), [ask]);
  const valid = !ask?.reason || reason.trim().length >= ask.reason.min;

  return (
    <Sheet open={!!ask} onClose={() => !busy && onClose()} title={ask?.title ?? ""}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ask || !valid) return;
          // Reste ouverte sur un refus à corriger, se ferme sinon.
          void ask.run(reason.trim()).then((outcome) => {
            if (outcome === "ok" || outcome === "unknown") onClose();
          });
        }}
      >
        {ask?.message ? <p className="text-sm text-ink-soft">{ask.message}</p> : null}
        {ask?.reason ? (
          <label className="block text-sm font-medium text-ink">
            {ask.reason.label}
            <input className="m-input mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex justify-end gap-2">
          <MButton variant="text" onClick={onClose} disabled={busy}>{t("m.cancel")}</MButton>
          <MButton type="submit" variant={ask?.danger ? "danger" : "filled"} disabled={busy || !valid}>
            {ask?.confirm}
          </MButton>
        </div>
      </form>
    </Sheet>
  );
}
