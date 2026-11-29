"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import { claimDevice, sessionUserId } from "@/lib/offline/account";
import { getOwner } from "@/lib/offline/owner-key";

/**
 * Rattache l'appareil au compte connecté. Lors d'un changement de compte,
 * rien n'est affiché tant que les données du précédent ne sont pas effacées.
 */
export function AccountGuard({ children }: { children: ReactNode }) {
  const { data } = useSession();
  const userId = sessionUserId(data);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const previous = getOwner();
    if (previous && previous !== userId) setSwitching(true);
    void claimDevice(userId)
      .catch(() => undefined)
      .finally(() => setSwitching(false));
  }, [userId]);

  return switching ? null : <>{children}</>;
}
