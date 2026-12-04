import { readRoute, writeRoute } from "@/lib/route";
import { follow, myPeople, unfollow } from "@/server/follows";

/** Mes gens et mes groupes. */
export const GET = readRoute(async ({ viewer }) => myPeople(viewer));
/** Suivre (ou ne plus suivre) une personne avec qui j'ai vécu un Moment : { username }. */
export const POST = writeRoute(async ({ viewer, body }) => follow(viewer, body));
export const DELETE = writeRoute(async ({ viewer, body }) => unfollow(viewer, body));
