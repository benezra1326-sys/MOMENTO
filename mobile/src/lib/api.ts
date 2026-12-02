import { API_URL } from "./config";
import { readToken } from "./storage";

/** Erreur renvoyée par le serveur : { code, message, details } comme sur le site. */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details?: Record<string, string>,
  ) {
    super(message);
  }
}

let memoryToken: string | null | undefined;
let onUnauthenticated: (() => void) | null = null;

export function setSessionToken(token: string | null) {
  memoryToken = token;
}

export function onSessionExpired(fn: (() => void) | null) {
  onUnauthenticated = fn;
}

type Options = { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown; form?: FormData; signal?: AbortSignal };

/**
 * Appelle l'API du site. Les apps s'identifient par l'en-tête X-Upclose-Client et envoient leur jeton
 * en « Authorization: Bearer ». Le cookie de session reste accepté (credentials: include) tant que
 * le serveur n'a pas encore la version qui rend le jeton.
 */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  if (memoryToken === undefined) memoryToken = await readToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": "fr",
    "X-Upclose-Client": "mobile",
  };
  if (memoryToken) headers.Authorization = `Bearer ${memoryToken}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? (body ? "POST" : "GET"),
      headers,
      body,
      credentials: "include",
      signal: opts.signal,
    });
  } catch {
    throw new ApiError("NETWORK", "Pas de connexion. Vérifie ton réseau et réessaie.", 0);
  }
  let json: { ok?: boolean; data?: T; error?: { code: string; message: string; details?: Record<string, string> } } | null = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok || !json || json.ok === false) {
    const err = json?.error;
    if (res.status === 401 || err?.code === "UNAUTHENTICATED") onUnauthenticated?.();
    throw new ApiError(err?.code ?? "HTTP_" + res.status, err?.message ?? "Une erreur est survenue. Réessaie.", res.status, err?.details);
  }
  return json.data as T;
}

export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    const first = e.details ? Object.values(e.details)[0] : undefined;
    return first ? `${e.message} ${first}` : e.message;
  }
  return "Une erreur est survenue. Réessaie.";
}
