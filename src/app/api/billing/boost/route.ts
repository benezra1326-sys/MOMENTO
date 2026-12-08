import { writeRoute } from "@/lib/route";
import { startBoostCheckout } from "@/server/billing";
import { countryFromHeaders } from "@/lib/pricing";

/** POST /api/billing/boost — achat d'un boost de 24 h à l'unité, au prix du pays. */
export const POST = writeRoute(async ({ req, viewer, body }) =>
  startBoostCheckout(viewer, req.headers.get("origin") ?? new URL(req.url).origin, body, countryFromHeaders(req.headers)),
);
