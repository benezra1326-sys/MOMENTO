import { prisma } from "@/lib/db";
import { apiTokenOk } from "@/server/bo/auth";
import { API_RESOURCES, apiResource } from "@/server/bo/data";
import { logSecurityEvent } from "@/server/security";

/**
 * API de lecture du back-office, pour une IA ou un outil (Authorization: Bearer <BO_API_TOKEN>).
 * GET /api/bo/v1/overview?periode=30 · daily · members · moments · participations · ratings · waitlist · reports · journal
 * Lecture seule. Chaque appel est écrit dans le journal (action « bo.api.read »).
 */
export async function GET(req: Request, ctx: { params: Promise<{ resource: string }> }) {
  if (!apiTokenOk(req)) {
    await logSecurityEvent("token_invalid", { path: "/api/bo/v1" });
    return Response.json({ ok: false, error: "Clé d'API invalide." }, { status: 401 });
  }
  const { resource } = await ctx.params;
  if (!(API_RESOURCES as readonly string[]).includes(resource)) return Response.json({ ok: false, error: "Ressource inconnue.", resources: API_RESOURCES }, { status: 404 });
  const p = Number(new URL(req.url).searchParams.get("periode"));
  const range = p === 7 || p === 90 || p === 365 ? p : 30;
  const data = await apiResource(resource, range);
  await prisma.auditEvent.create({ data: { actorId: "api", action: "bo.api.read", targetType: "api", targetId: resource, note: `periode=${range}` } });
  return Response.json({ ok: true, resource, generatedAt: new Date().toISOString(), data }, { headers: { "cache-control": "no-store" } });
}
