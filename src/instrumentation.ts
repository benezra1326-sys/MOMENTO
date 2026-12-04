/**
 * Au démarrage du serveur : voir instrumentation-node.ts (côté Node seulement, jamais en edge).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
