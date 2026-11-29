/**
 * Dernier compte connecté sur cet appareil, pour l'écran « session expirée ».
 * Jamais de mot de passe ; effacé à la déconnexion.
 */

export type SessionHint = { phone: string; country: string; name?: string };

export const SESSION_HINT_KEY = "akiba-session-hint";

export function readSessionHint(): SessionHint | null {
  try {
    const hint = JSON.parse(
      localStorage.getItem(SESSION_HINT_KEY) ?? "null",
    ) as SessionHint | null;
    return hint?.phone && hint.country ? hint : null;
  } catch {
    return null;
  }
}

export function saveSessionHint(hint: SessionHint | null): void {
  try {
    if (hint) localStorage.setItem(SESSION_HINT_KEY, JSON.stringify(hint));
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    /* stockage indisponible */
  }
}
