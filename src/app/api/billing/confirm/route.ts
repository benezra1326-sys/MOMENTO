import { z } from "zod";
import { readRoute, writeRoute } from "@/lib/route";
import { confirmCheckout, getBilling } from "@/server/billing";

/** POST /api/billing/confirm — vérifie la session Stripe au retour du paiement. */
export const POST = writeRoute(async ({ viewer, body }) => confirmCheckout(viewer, z.object({ sessionId: z.string() }).parse(body).sessionId));

/** GET /api/billing/confirm — offre réelle du compte (page de remerciement après un paiement simulé ou un changement d'offre). */
export const GET = readRoute(async ({ viewer }) => getBilling(viewer));
