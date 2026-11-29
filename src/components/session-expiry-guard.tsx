"use client";

import { useEffect, useRef } from "react";
import { getSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { BFF_UNAUTHORIZED_EVENT } from "@/lib/bff-fetch";
import { readSessionHint, saveSessionHint } from "@/lib/session-hint";

/** Session impossible à renouveler : retour à la connexion, puis à la page. */
export function SessionExpiryGuard() {
  const pathname = usePathname();
  const leaving = useRef(false);

  useEffect(() => {
    if (!pathname.startsWith("/app")) return;
    const onUnauthorized = async (event: Event) => {
      const detail = (event as CustomEvent<{ expired?: boolean }>).detail;
      if (!detail?.expired || leaving.current) return;
      leaving.current = true;
      const hint = readSessionHint();
      if (hint && !hint.name) {
        const name = (await getSession().catch(() => null))?.user?.name;
        if (name) saveSessionHint({ ...hint, name });
      }
      const back = `${window.location.pathname}${window.location.search}`;
      window.location.assign(
        `/login?expired=1&callbackUrl=${encodeURIComponent(back)}`,
      );
    };
    window.addEventListener(BFF_UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(BFF_UNAUTHORIZED_EVENT, onUnauthorized);
  }, [pathname]);

  return null;
}
