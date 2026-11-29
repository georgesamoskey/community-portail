"use client";

import { useRef, useState } from "react";
import { isUncertain } from "@/components/mobile/mm-form";
import { useI18n } from "@/lib/i18n/context";
import { haptic } from "@/lib/native";

/** `unknown` : envoyé peut-être ; `refused` : à corriger ; `busy` : ignoré. */
export type Outcome = "ok" | "refused" | "unknown" | "busy";

export type Message = { tone: "ok" | "error"; text: string } | null;

/**
 * Une écriture à la fois. Sans réponse du serveur, rien n'est rejoué : le
 * message invite à vérifier et les données sont relues.
 */
export function useGuarded(reload: () => void) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const lock = useRef(false);

  const run = async (
    task: () => Promise<unknown>,
    success?: string,
  ): Promise<Outcome> => {
    if (lock.current) return "busy";
    lock.current = true;
    setBusy(true);
    setMessage(null);
    try {
      await task();
      haptic("success");
      if (success) setMessage({ tone: "ok", text: success });
      reload();
      return "ok";
    } catch (e) {
      haptic("error");
      const unknown = isUncertain(e);
      setMessage({
        tone: "error",
        text: unknown ? t("m.payment_unconfirmed") : (e as Error).message,
      });
      if (unknown) reload();
      return unknown ? "unknown" : "refused";
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return { busy, message, setMessage, run };
}
