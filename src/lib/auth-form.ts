/** Règles de saisie de `LoginScreen` et `ForgotPasswordScreen` (app Android). */

import { isValidPhone, splitPhone } from "@/lib/cotisation-form";
import { COUNTRY_META, type CountryCode } from "@/lib/i18n/config";

export const MIN_PASSWORD = 6;

export const cleanPhone = (raw: string) => raw.replace(/[^\d+]/g, "");

export const cleanReferral = (raw: string) =>
  raw.replace(/[^\p{L}\p{N}]/gu, "").toUpperCase().slice(0, 12);

export const cleanOtp = (raw: string) => raw.replace(/\D/g, "").slice(0, 6);

/** Premier code à 6 chiffres isolé d'un texte collé. */
export const otpFromText = (text: string) =>
  text.match(/\b(\d{6})\b/)?.[1] ?? null;

export function phoneValidFor(phone: string, country: CountryCode): boolean {
  const { dial, local } = splitPhone(phone, COUNTRY_META[country].dial);
  return isValidPhone(dial, local);
}

/** Robustesse de 1 (faible) à 4 (excellente). */
export function passwordStrength(password: string): 1 | 2 | 3 | 4 {
  if (password.length < MIN_PASSWORD) return 1;
  let score = 0;
  if (password.length >= 8) score++;
  if (/\p{Ll}/u.test(password) && /\p{Lu}/u.test(password)) score++;
  if (/\p{Nd}/u.test(password)) score++;
  if (/[^\p{L}\p{N}]/u.test(password)) score++;
  return Math.min(4, Math.max(1, score)) as 1 | 2 | 3 | 4;
}

export const countdown = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * Destination après connexion : uniquement un chemin du portail, jamais une
 * adresse externe glissée dans le lien.
 */
export function safeCallback(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || /^\/[/\\]/.test(raw) || /[\u0000-\u001f\\]/.test(raw)) {
    return "/app";
  }
  return raw;
}

/** Numéro partiellement masqué : indicatif et deux derniers chiffres. */
export function maskPhone(phone: string, country: CountryCode): string {
  const { dial, local } = splitPhone(phone, COUNTRY_META[country].dial);
  if (local.length <= 2) return phone;
  return `${dial} ${"•".repeat(local.length - 2)}${local.slice(-2)}`;
}
