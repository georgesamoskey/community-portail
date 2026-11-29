/** Règles de saisie de `DeclareCotisationScreen` (app Android). */

import { COUNTRIES, COUNTRY_META } from "@/lib/i18n/config";

export const MIN_AMOUNT = 100;
export const MAX_AMOUNT = 10_000_000;
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export function amountLimits(settings?: {
  minCotisation?: number | null;
  maxCotisation?: number | null;
}) {
  const min = Number(settings?.minCotisation) || MIN_AMOUNT;
  const max = Number(settings?.maxCotisation) || MAX_AMOUNT;
  /** Montant imposé quand les deux limites sont égales. */
  const fixed = settings?.minCotisation && min === max ? min : null;
  return { min, max, fixed };
}

export function amountError(
  amount: number,
  limits: { min: number; max: number },
): "invalid" | "too_low" | "too_high" | null {
  if (!Number.isFinite(amount) || amount <= 0) return "invalid";
  if (amount < limits.min) return "too_low";
  if (amount > limits.max) return "too_high";
  return null;
}

/**
 * Sépare un numéro saisi ou collé en indicatif et partie locale. Un numéro
 * international d'un pays connu change l'indicatif.
 */
export function splitPhone(
  raw: string,
  dial: string,
): { dial: string; local: string } {
  const compact = raw.replace(/[^\d+]/g, "");
  const international = compact.startsWith("+") || compact.startsWith("00");
  let digits = compact.replace(/\D/g, "");
  if (!international) return { dial, local: digits.replace(/^0+/, "") };
  if (compact.startsWith("00")) digits = digits.slice(2);
  const found = COUNTRIES.map((c) => COUNTRY_META[c].dial).find((d) =>
    digits.startsWith(d.slice(1)),
  );
  return found
    ? { dial: found, local: digits.slice(found.length - 1).replace(/^0+/, "") }
    : { dial: "+", local: digits };
}

export function isValidPhone(dial: string, local: string): boolean {
  return local.length >= 6 && /^\+\d{8,15}$/.test(`${dial}${local}`);
}
