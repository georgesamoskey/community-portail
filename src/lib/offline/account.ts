/**
 * Isolation des données locales entre comptes d'un même appareil.
 *
 * - Les données lues (caches, messages, médias, verrous) sont effacées à la
 *   déconnexion et au changement de compte.
 * - Les actions en attente portent leur propriétaire : après une session
 *   expirée, elles sont conservées et ne partent que sous ce compte.
 */

import { getSession } from "next-auth/react";
import { clearChatData, listChatOutbox, removeChatOutbox, stampChatOutbox } from "@/lib/chat-cache";
import { clearBffCache } from "./bff-cache";
import { clearPreparedData, deletePending, listPending, upsertPending } from "./db";
import { getOwner, isOwnedBy, setOwner } from "./owner-key";
import { saveSessionHint } from "@/lib/session-hint";

/** Réglages personnels. Thème, langue et rappels d'installation restent. */
const PERSONAL_KEYS = [
  "akiba-webauthn-lock",
  "akiba-webauthn-cred",
  "akiba-webauthn-idle",
  "akiba-app-pin",
  "akiba-pin-lock",
  "akiba-chat-seen",
  "akiba-secure-salt",
  "akiba-push-prompt-dismissed-at",
  "akiba-push-prompt-after-send",
  "akiba-push-prompt-after-pay",
  "community-portal:onboarding-v1",
  "community-portal:last-visit",
  "akiba-home-checklist-hidden",
];

/** Un nettoyage en échec ne doit pas empêcher les suivants. */
async function attempt(label: string, task: () => Promise<unknown>) {
  try {
    await task();
  } catch (e) {
    console.warn(`[akiba] nettoyage « ${label} » impossible`, e);
  }
}

export async function purgeLocalData(): Promise<void> {
  for (const key of PERSONAL_KEYS) localStorage.removeItem(key);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("akiba-sec:")) localStorage.removeItem(key);
  }
  sessionStorage.removeItem("akiba-clip-seen");

  await attempt("cache API", clearBffCache);
  await attempt("paquet hors ligne", clearPreparedData);
  await attempt("messages", clearChatData);
  await attempt("caches", async () => {
    if (typeof caches === "undefined") return;
    // Le précache ne contient que les fichiers de l'application.
    const names = (await caches.keys()).filter((n) => !n.includes("precache"));
    await Promise.all(names.map((n) => caches.delete(n)));
  });
  await attempt("badge", async () => navigator.clearAppBadge?.());
}

async function pushSubscription(): Promise<PushSubscription | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager?.getSubscription()) ?? null;
}

/**
 * Coupe les notifications sur cet appareil. `notifyServer` exige que la
 * session du compte abonné soit encore ouverte.
 */
export async function unregisterPush(notifyServer: boolean): Promise<void> {
  await attempt("notifications", async () => {
    const sub = await pushSubscription();
    if (!sub) return;
    if (notifyServer) {
      await attempt("désinscription serveur", async () => {
        const res = await fetch("/api/eagaseke/notifications/devices/fcm-token", {
          method: "DELETE",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: JSON.stringify(sub.toJSON()) }),
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      });
    }
    // Même sans le serveur, l'abonnement devient invalide.
    await sub.unsubscribe();
  });
}

async function stampUnowned(ownerId: string): Promise<void> {
  await attempt("file cotisations", async () => {
    for (const item of await listPending()) {
      if (!item.ownerId) await upsertPending({ ...item, ownerId });
    }
  });
  await attempt("file messages", () => stampChatOutbox(ownerId));
}

let claiming: Promise<void> = Promise.resolve();

/** Rattache l'appareil au compte `id`, en nettoyant si le compte change. */
export function claimDevice(id: string): Promise<void> {
  const next = claiming.then(async () => {
    const previous = getOwner();
    if (previous === id) return;
    await stampUnowned(previous ?? id);
    if (previous) {
      await unregisterPush(false);
      await purgeLocalData();
    }
    setOwner(id);
  });
  claiming = next.catch(() => undefined);
  return next;
}

export function sessionUserId(
  session: {
    error?: string;
    user?: { id?: string; preferred_username?: string };
  } | null,
): string | null {
  if (!session?.user || session.error) return null;
  return session.user.id || session.user.preferred_username || null;
}

/** Compte réellement connecté, à vérifier avant tout envoi de la file. */
export async function ensureOwner(): Promise<string | null> {
  const id = sessionUserId(await getSession());
  if (!id) return null;
  await claimDevice(id);
  return id;
}

/** Nombre d'actions du compte courant qui n'ont pas été envoyées. */
export async function countUnsent(): Promise<number> {
  const owner = getOwner();
  const cotisations = (await listPending()).filter((i) =>
    isOwnedBy(i.ownerId, owner),
  );
  return cotisations.length + (await listChatOutbox()).length;
}

/** Déconnexion confirmée : supprime la file du compte puis les données lues. */
export async function forgetCurrentAccount(): Promise<void> {
  const owner = getOwner();
  await attempt("file cotisations", async () => {
    for (const item of await listPending()) {
      if (isOwnedBy(item.ownerId, owner)) await deletePending(item.id);
    }
  });
  await attempt("file messages", async () => {
    for (const item of await listChatOutbox()) {
      await removeChatOutbox(item.clientMessageId);
    }
  });
  await purgeLocalData();
  saveSessionHint(null);
  setOwner(null);
}
