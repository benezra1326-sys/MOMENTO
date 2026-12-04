import { getViewer } from "@/lib/auth";
import { fail } from "@/lib/api";
import { verificationSheet } from "@/server/verification";
import { boModerator } from "@/server/bo/auth";

/** GET /api/admin/verifications/:id/planche : la planche du selfie vidéo, pour la modération uniquement. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const sheet = await verificationSheet((await getViewer()) ?? (await boModerator()), id);
    return new Response(new Uint8Array(sheet.data), {
      headers: { "content-type": sheet.type, "cache-control": "private, no-store", "x-robots-tag": "noindex" },
    });
  } catch (e) {
    return fail(e);
  }
}
