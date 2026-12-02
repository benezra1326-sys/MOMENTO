import { writeRoute } from "@/lib/route";
import { openBillingPortal } from "@/server/billing";

/** POST /api/billing/portal — ouvre l'espace Stripe du membre (carte, factures, résiliation). */
export const POST = writeRoute(async ({ req, viewer }) => openBillingPortal(viewer, req.headers.get("origin") ?? new URL(req.url).origin));
