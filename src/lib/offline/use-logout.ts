"use client";

import { useCallback, useState } from "react";
import { signOut } from "next-auth/react";
import { useI18n } from "@/lib/i18n/context";
import { flushChatOutbox } from "@/lib/flush-chat-outbox";
import { countUnsent, forgetCurrentAccount, unregisterPush } from "./account";
import { flushPendingSync } from "./sync-manager";

const FLUSH_TIMEOUT_MS = 8000;

/** Déconnexion membre : envoyer, prévenir, nettoyer, puis fermer la session. */
export function useLogout() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const logout = useCallback(async () => {
    setBusy(true);
    try {
      await Promise.race([
        flushPendingSync().then(() => flushChatOutbox()),
        new Promise((resolve) => setTimeout(resolve, FLUSH_TIMEOUT_MS)),
      ]).catch(() => undefined);

      const unsent = await countUnsent().catch(() => 0);
      if (unsent > 0 && !window.confirm(t("pwa.logoutPending", { n: unsent }))) {
        return;
      }
      await unregisterPush(true);
      await forgetCurrentAccount();
      await signOut({ callbackUrl: "/login" });
    } finally {
      setBusy(false);
    }
  }, [t]);

  return { logout, busy };
}
