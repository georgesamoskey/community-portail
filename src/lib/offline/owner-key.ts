/** Compte auquel appartiennent les données locales de cet appareil. */

const OWNER_KEY = "akiba-owner";

export function getOwner(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(OWNER_KEY);
}

export function setOwner(id: string | null): void {
  if (typeof localStorage === "undefined") return;
  if (id) localStorage.setItem(OWNER_KEY, id);
  else localStorage.removeItem(OWNER_KEY);
}

/** Une action sans propriétaire date d'avant le suivi : compte courant. */
export function isOwnedBy(
  itemOwner: string | undefined,
  owner: string | null,
): boolean {
  return !itemOwner || itemOwner === owner;
}
