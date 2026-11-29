const held = new Set<string>();

/**
 * Exécute `task` seule, tous onglets confondus (Web Locks). Retourne `null`
 * sans rien faire si le verrou est déjà pris.
 */
export async function withLock<T>(
  name: string,
  task: () => Promise<T>,
): Promise<T | null> {
  if (held.has(name)) return null;
  held.add(name);
  try {
    if (typeof navigator !== "undefined" && navigator.locks) {
      return await navigator.locks.request(
        name,
        { ifAvailable: true },
        async (lock) => (lock ? task() : null),
      );
    }
    return await task();
  } finally {
    held.delete(name);
  }
}
