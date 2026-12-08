import { writeRoute } from "@/lib/route";
import { startCheckout } from "@/server/billing";
import { countryFromHeaders } from "@/lib/pricing";

/** POST /api/billing/checkout — démarre le paiement Upclose+ ou Black (Stripe Checkout, ou paiement simulé), au prix du pays. */
export const POST = writeRoute(async ({ req, viewer, body }) =>
  startCheckout(viewer, req.headers.get("origin") ?? new URL(req.url).origin, body, countryFromHeaders(req.headers)),
);
