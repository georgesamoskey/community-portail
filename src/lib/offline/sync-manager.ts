/**
 * Source de vérité file hors-ligne (parité OfflineSyncManager Android).
 * - enqueue cotisations → IndexedDB
 * - flush via POST /regional/offline/sync (+ checksum MD5)
 * - prepare via POST /regional/offline/prepare au retour réseau
 * - une action n'est envoyée que sous le compte qui l'a créée, et n'est
 *   jamais supprimée sans envoi réussi ou demande de l'utilisateur
 */

import { bffFetch, BffError } from "@/lib/bff-fetch";
import { flushChatOutbox } from "@/lib/flush-chat-outbox";
import { checksumForData } from "./checksum";
import {
  deletePending,
  getLastPrepareMeta,
  listPending,
  markPendingAttempt,
  savePreparedBundle,
  upsertPending,
} from "./db";
import { ensureOwner } from "./account";
import { withLock } from "./lock";
import { getOwner, isOwnedBy } from "./owner-key";
import {
  MAX_AUTO_ATTEMPTS,
  verdictForRequestError,
  verdictForResult,
  type SyncVerdict,
} from "./sync-policy";
import {
  ACTION_CREATE,
  TYPE_COTISATION,
  type OfflineBundleItem,
  type OfflineCotisationPayload,
  type OfflinePrepareResponse,
  type OfflineSyncResponse,
  type PendingSyncItem,
} from "./types";

const PREPARE_MIN_INTERVAL_MS = 5 * 60 * 1000;
const PERIODIC_FLUSH_MS = 15 * 60 * 1000;

type Listener = () => void;

let started = false;
let periodicTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<Listener>();

function notify() {
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

export function subscribeOfflineSync(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine;
}

function newId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function enqueueCotisation(
  payload: OfflineCotisationPayload,
  clientId?: string,
): Promise<string> {
  const id = newId();
  const now = Date.now();
  const item: PendingSyncItem = {
    id,
    entityType: TYPE_COTISATION,
    actionType: ACTION_CREATE,
    payload: JSON.stringify(payload),
    clientId: clientId ?? id,
    ownerId: getOwner() ?? undefined,
    status: "pending",
    attempts: 0,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };
  await upsertPending(item);
  notify();
  if (isOnline()) {
    void flushPendingSync();
  }
  return id;
}

function parseCotisationPayload(
  raw: string,
): OfflineCotisationPayload | null {
  try {
    const p = JSON.parse(raw) as OfflineCotisationPayload;
    if (!p?.contributionId || typeof p.montant !== "number") return null;
    return p;
  } catch {
    return null;
  }
}

function isMobileMoney(payload: OfflineCotisationPayload): boolean {
  return payload.paymentMethod?.toLowerCase() === "mobile_money";
}

type Outcome = { action: PendingSyncItem; verdict: SyncVerdict; error: string };

async function syncCotisationBatch(
  actions: PendingSyncItem[],
): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  const sent: Array<{ action: PendingSyncItem; item: OfflineBundleItem }> = [];

  for (const action of actions) {
    const payload = parseCotisationPayload(action.payload);
    if (action.actionType !== ACTION_CREATE || !payload) {
      outcomes.push({
        action,
        verdict: "rejected",
        error: payload ? "Action non supportée" : "Payload invalide",
      });
      continue;
    }
    sent.push({
      action,
      item: {
        type: "cotisation",
        id: action.clientId?.trim() || action.id,
        updatedAt: new Date().toISOString(),
        operation: "create",
        payload,
      },
    });
  }

  if (sent.length === 0) return outcomes;
  const items = sent.map((s) => s.item);

  try {
    const response = await bffFetch<OfflineSyncResponse>(
      "/regional/offline/sync",
      {
        method: "POST",
        body: JSON.stringify({ data: items, checksum: checksumForData(items) }),
      },
    );

    const mmIds: string[] = [];
    for (const { action, item } of sent) {
      const result = response.results?.find((r) => r.localId === item.id);
      const mm = isMobileMoney(item.payload);
      const verdict = verdictForResult(result, mm);
      outcomes.push({
        action,
        verdict,
        error: result?.error || "Réponse de synchronisation incomplète",
      });
      if (verdict === "done" && mm && result?.cotisationId) {
        mmIds.push(result.cotisationId);
      }
    }

    if (mmIds.length > 0) {
      void bffFetch("/regional/offline/mobile-money/refresh", {
        method: "POST",
        body: JSON.stringify({ cotisationIds: [...new Set(mmIds)].slice(0, 50) }),
      }).catch(() => undefined);
    }
  } catch (e) {
    const status = e instanceof BffError ? e.status : 0;
    for (const { action, item } of sent) {
      outcomes.push({
        action,
        verdict: verdictForRequestError(status, isMobileMoney(item.payload)),
        error: (e as Error).message || "Erreur réseau",
      });
    }
  }
  return outcomes;
}

/**
 * Un élément resté en `syncing` vient d'une page fermée pendant l'envoi.
 * Les espèces ne sont pas renvoyées d'office (doublon possible).
 */
async function recoverInterrupted(
  items: PendingSyncItem[],
): Promise<PendingSyncItem[]> {
  const ready: PendingSyncItem[] = [];
  for (const item of items) {
    if (item.status === "pending") ready.push(item);
    if (item.status !== "syncing") continue;
    const payload = parseCotisationPayload(item.payload);
    if (payload && isMobileMoney(payload)) {
      ready.push(item);
    } else {
      await markPendingAttempt(item, {
        error: "Envoi interrompu",
        failureKind: "review",
      });
    }
  }
  return ready;
}

/** Envoie les actions en attente. Les échecs ne repartent que via `retryPending`. */
export async function flushPendingSync(): Promise<{
  synced: number;
  failed: number;
}> {
  const nothing = { synced: 0, failed: 0 };
  if (!isOnline()) return nothing;
  const run = await withLock("akiba-sync-cotisations", async () => {
    const owner = await ensureOwner();
    if (!owner) return nothing;
    const mine = (await listPending()).filter(
      (a) => a.entityType === TYPE_COTISATION && isOwnedBy(a.ownerId, owner),
    );
    const ready = await recoverInterrupted(mine);
    if (ready.length === 0) {
      notify();
      return nothing;
    }

    for (const a of ready) {
      await upsertPending({ ...a, status: "syncing", updatedAt: Date.now() });
    }
    notify();

    let synced = 0;
    let failed = 0;
    for (const { action, verdict, error } of await syncCotisationBatch(ready)) {
      if (verdict === "done") {
        await deletePending(action.id);
        synced++;
        continue;
      }
      failed++;
      const exhausted = action.attempts + 1 >= MAX_AUTO_ATTEMPTS;
      await markPendingAttempt(action, {
        error,
        failureKind:
          verdict === "retry" ? (exhausted ? "review" : undefined) : verdict,
      });
    }
    notify();
    return { synced, failed };
  });
  return run ?? nothing;
}

/** Renvoi demandé explicitement par l'utilisateur. */
export async function retryPending(id: string): Promise<void> {
  const item = (await listPendingActions()).find((a) => a.id === id);
  if (!item) return;
  await upsertPending({
    ...item,
    status: "pending",
    failureKind: undefined,
    attempts: 0,
    updatedAt: Date.now(),
  });
  notify();
  await flushPendingSync();
}

/** Suppression demandée explicitement par l'utilisateur. */
export async function discardPending(id: string): Promise<void> {
  await deletePending(id);
  notify();
}

export async function prepareForOffline(force = false): Promise<number> {
  if (!isOnline() || !(await ensureOwner())) return 0;
  if (!force) {
    const meta = await getLastPrepareMeta();
    if (meta && Date.now() - meta.at < PREPARE_MIN_INTERVAL_MS) {
      return meta.count;
    }
  }
  try {
    const res = await bffFetch<OfflinePrepareResponse>(
      "/regional/offline/prepare",
      {
        method: "POST",
        body: JSON.stringify({
          dataTypes: ["contribution", "cotisation", "tontine", "message"],
          options: { days: 30 },
        }),
      },
    );
    const data = res.data ?? [];
    await savePreparedBundle(data);
    notify();
    return data.length;
  } catch {
    return 0;
  }
}

export async function getPendingCount(): Promise<number> {
  const rows = await listPendingActions();
  return rows.filter((r) => r.status !== "failed").length;
}

/** Actions du compte courant. */
export async function listPendingActions(): Promise<PendingSyncItem[]> {
  const owner = getOwner();
  const rows = await listPending();
  return rows.filter((r) => isOwnedBy(r.ownerId, owner));
}

/** Démarre observe réseau + flush périodique (comme WorkManager 15 min). */
export function startOfflineSyncRuntime(): () => void {
  if (typeof window === "undefined" || started) {
    return () => undefined;
  }
  started = true;

  const onOnline = () => {
    void flushPendingSync()
      .then(() => flushChatOutbox())
      .then(() => prepareForOffline());
  };
  const onOffline = () => notify();

  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);

  if (isOnline()) {
    void flushPendingSync()
      .then(() => flushChatOutbox())
      .then(() => prepareForOffline());
  }

  periodicTimer = setInterval(() => {
    if (!isOnline()) return;
    void flushPendingSync().then(() => flushChatOutbox());
  }, PERIODIC_FLUSH_MS);

  // Background Sync API (Chrome / Android PWA)
  if ("serviceWorker" in navigator && "SyncManager" in window) {
    void navigator.serviceWorker.ready
      .then((reg) => {
        const syncReg = reg as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        };
        return syncReg.sync?.register("akiba-offline-sync");
      })
      .catch(() => undefined);
  }

  return () => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    if (periodicTimer) clearInterval(periodicTimer);
    periodicTimer = null;
    started = false;
  };
}
