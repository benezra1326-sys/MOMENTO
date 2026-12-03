/**
 * Chemin de retour interne (paramètres « suite », « retour », « next ») : on n'accepte qu'un chemin
 * relatif au site, jamais une adresse qui ferait sortir d'Upclose. Refuse notamment « //site »,
 * « /\site », les barres obliques inverses, les caractères de contrôle et les URL absolues.
 */
export function safePath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 500) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  if (raw.includes("\\")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  try {
    const base = "https://upclose.invalid";
    const u = new URL(raw, base);
    if (u.origin !== base) return null;
  } catch {
    return null;
  }
  return raw;
}
