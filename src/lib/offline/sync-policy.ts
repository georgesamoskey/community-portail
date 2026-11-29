/**
 * Que faire d'une action en file après une tentative de synchronisation.
 *
 * Le serveur ne déduplique que les paiements Mobile Money (référence
 * `offline-<id>`). Une cotisation en espèces renvoyée après une réponse
 * perdue serait créée deux fois : dans le doute, c'est à l'utilisateur de
 * décider.
 */

export type SyncVerdict =
  /** Parti : retirer de la file. */
  | "done"
  /** Peut être renvoyé automatiquement sans risque. */
  | "retry"
  /** Peut-être déjà reçu : vérification par l'utilisateur. */
  | "review"
  /** Refusé par le serveur : à corriger ou supprimer. */
  | "rejected";

export const MAX_AUTO_ATTEMPTS = 10;

/** Refus avant tout traitement (session, proxy, débit) : rien n'a été écrit. */
const NOT_PROCESSED = new Set([401, 403, 408, 425, 429]);
const REFUSED = new Set([400, 404, 409, 413, 415, 422]);
const DEAD_PAYMENT = new Set(["rejected", "cancelled", "failed"]);

function ambiguous(isMobileMoney: boolean): SyncVerdict {
  return isMobileMoney ? "retry" : "review";
}

/** La requête entière a échoué (`status` 0 = réseau). */
export function verdictForRequestError(
  status: number,
  isMobileMoney: boolean,
): SyncVerdict {
  if (NOT_PROCESSED.has(status)) return "retry";
  if (REFUSED.has(status)) return "rejected";
  return ambiguous(isMobileMoney);
}

/** Réponse du serveur pour un élément (`undefined` = élément absent). */
export function verdictForResult(
  result: { status: string; cotisationStatus?: string | null } | undefined,
  isMobileMoney: boolean,
): SyncVerdict {
  if (!result) return ambiguous(isMobileMoney);
  if (result.status === "synced" || result.status === "skipped") {
    const state = result.cotisationStatus?.toLowerCase() ?? "";
    return DEAD_PAYMENT.has(state) ? "rejected" : "done";
  }
  if (result.status === "conflict") return "rejected";
  return ambiguous(isMobileMoney);
}
