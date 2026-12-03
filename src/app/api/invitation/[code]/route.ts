import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { INVITE_COOKIE } from "@/lib/invite-cookie";
import { normalizeCode, redeemInvitation } from "@/server/invitations";

/**
 * GET /api/invitation/:code : « J'accepte l'invitation ».
 * Connecté : l'invitation est utilisée tout de suite. Sinon le code est gardé en cookie (7 jours) et la
 * personne crée son compte ; il est utilisé à l'inscription, quel que soit le moyen choisi.
 */
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = normalizeCode((await ctx.params).code);
  const base = new URL(req.url);
  if (!code) return NextResponse.redirect(new URL("/inscription", base));
  const viewer = await getViewer().catch(() => null);
  if (viewer) {
    const res = await redeemInvitation(viewer.id, code).catch(() => ({ ok: false }));
    return NextResponse.redirect(new URL(res.ok ? "/" : `/invitation/${code}?erreur=1`, base));
  }
  const out = NextResponse.redirect(new URL(`/inscription?code=${code}`, base));
  out.cookies.set(INVITE_COOKIE, code, { path: "/", maxAge: 7 * 86400, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  return out;
}
