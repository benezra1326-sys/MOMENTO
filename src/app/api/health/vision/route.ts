import { NextResponse } from "next/server";
import { visionClient } from "@/server/vision";

export const dynamic = "force-dynamic";

/** Vérifie que l'IA de vérification répond (protégé par VISION_HEALTH_TOKEN). */
export async function GET(req: Request) {
  const token = process.env.VISION_HEALTH_TOKEN;
  if (!token || new URL(req.url).searchParams.get("k") !== token) return NextResponse.json({ ok: false }, { status: 404 });
  const v = await visionClient();
  if (!v) return NextResponse.json({ ok: false, step: "no-credentials", oidcHeader: !!req.headers.get("x-vercel-oidc-token"), oidcEnv: !!process.env.VERCEL_OIDC_TOKEN });
  try {
    const r = await v.client.messages.create({ model: v.model, max_tokens: 5, messages: [{ role: "user", content: "Réponds: ok" }] });
    const text = r.content.map((c) => (c.type === "text" ? c.text : "")).join("");
    return NextResponse.json({ ok: true, model: v.model, text });
  } catch (e) {
    const err = e as { status?: number; message?: string };
    return NextResponse.json({ ok: false, step: "call", model: v.model, status: err.status ?? null, message: String(err.message ?? e).slice(0, 300) });
  }
}
