import { writeRoute } from "@/lib/route";
import { simulateBoostPayment } from "@/server/billing";

/** POST /api/billing/simulate-boost — boost à l'unité en paiement de test (aucun débit). */
export const POST = writeRoute(async ({ viewer, body }) => simulateBoostPayment(viewer, body));
