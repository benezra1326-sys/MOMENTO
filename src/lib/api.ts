import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError, isDatabaseUnavailable } from "./errors";
import { getT } from "./i18n/server";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

/** Convertit toute erreur en réponse JSON stable { ok:false, error:{ code, message } }. */
export async function fail(err: unknown) {
  const t = await getT();
  const tr = (d?: Record<string, string>) => d && Object.fromEntries(Object.entries(d).map(([k, v]) => [k, t(v)]));
  if (err instanceof AppError) {
    return NextResponse.json(
      { ok: false, error: { code: err.code, message: t(err.message), details: tr(err.details) } },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    const details: Record<string, string> = {};
    // Premier problème de chaque champ seulement : c'est le plus utile (« 3 caractères minimum » avant le format).
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "_";
      if (!(key in details)) details[key] = t(issue.message);
    }
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: t("Certains champs sont invalides."), details } },
      { status: 400 },
    );
  }
  if (isDatabaseUnavailable(err)) {
    console.error("[db] base de données injoignable", err);
    return NextResponse.json(
      { ok: false, error: { code: "DATABASE_UNAVAILABLE", message: t("Service momentanément indisponible. Réessaie dans un instant.") } },
      { status: 503 },
    );
  }
  console.error("[api] erreur inattendue", err);
  return NextResponse.json(
    { ok: false, error: { code: "INTERNAL", message: t("Une erreur inattendue est survenue.") } },
    { status: 500 },
  );
}

/** Protection CSRF simple : les mutations doivent venir de la même origine. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) {
    // Sans en-tête Origin (outils CLI, serveur à serveur) : un navigateur signale quand même
    // une requête venue d'un autre site via Sec-Fetch-Site. On la refuse.
    const site = req.headers.get("sec-fetch-site");
    if (site === "cross-site" || site === "same-site") throw new AppError("FORBIDDEN", "Origine refusée.");
    return;
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError("FORBIDDEN", "Origine refusée.");
  }
  if (originHost !== host) throw new AppError("FORBIDDEN", "Origine refusée.");
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError("VALIDATION", "Corps de requête JSON invalide.");
  }
}
