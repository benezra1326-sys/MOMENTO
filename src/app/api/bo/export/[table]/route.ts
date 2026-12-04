import { boViewer, can, logEvent } from "@/server/bo/auth";
import { dailyRows, membersRows, momentsRows, participationsRows, ratingsRows, toCsv, today } from "@/server/bo/data";

/** GET /api/bo/export/:table : CSV pour un admin connecté au back-office. */
export async function GET(_req: Request, ctx: { params: Promise<{ table: string }> }) {
  const viewer = await boViewer();
  if (!viewer || !can(viewer, "export")) return new Response("Accès refusé", { status: 403 });
  const { table } = await ctx.params;
  const make: Record<string, () => Promise<Record<string, unknown>[]>> = {
    membres: () => membersRows(true),
    moments: momentsRows,
    participations: participationsRows,
    notes: ratingsRows,
    stats: dailyRows,
  };
  if (!make[table]) return new Response("Inconnu", { status: 404 });
  const csv = toCsv((await make[table]()) as never);
  await logEvent(viewer.id, "bo.export", "export", table);
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="upclose-${table}-${today()}.csv"`, "cache-control": "no-store" } });
}
