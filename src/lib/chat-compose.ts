/** Règles de la barre de saisie des discussions (app Android). */

export const MAX_CHAT_FILE_BYTES = 20 * 1024 * 1024;

/** Sondage publiable : une question et au moins deux options. */
export function pollInput(question: string, options: string[]) {
  const kept = options.map((o) => o.trim()).filter(Boolean);
  return question.trim() && kept.length >= 2
    ? { question: question.trim(), options: kept }
    : null;
}
