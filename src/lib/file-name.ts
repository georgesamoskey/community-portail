/** Nom de fichier annoncé par le serveur (`Content-Disposition`). */
export function fileNameFrom(
  disposition: string | null,
  fallback: string,
): string {
  const match = disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  if (!match) return fallback;
  let name = match[1].trim();
  try {
    name = decodeURIComponent(name);
  } catch {
    /* nom brut */
  }
  // Jamais de chemin dans un nom de téléchargement.
  return name.split(/[\\/]/).pop() || fallback;
}
