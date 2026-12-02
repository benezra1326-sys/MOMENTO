import { NextResponse } from "next/server";
import { handleStripeEvent, verifyStripeSignature } from "@/server/billing";
import { logSecurityEvent } from "@/server/security";

export const dynamic = "force-dynamic";

/**
 * POST /api/billing/webhook — événements Stripe (paiement, renouvellement, échec, résiliation).
 * Seuls les appels signés avec STRIPE_WEBHOOK_SECRET sont acceptés. Une erreur renvoie 500 :
 * Stripe réessaie alors automatiquement.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ ok: false }, { status: 404 });
  const payload = await req.text();
  if (payload.length > 512_000 || !verifyStripeSignature(payload, req.headers.get("stripe-signature"), secret)) {
    await logSecurityEvent("webhook_signature_invalid", { path: "/api/billing/webhook" });
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  let event: { id: string; type: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(payload);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  try {
    const result = await handleStripeEvent(event);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    console.error(`[billing] webhook ${event.type} ${event.id} en échec`, e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
