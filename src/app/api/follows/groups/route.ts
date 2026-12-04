import { writeRoute } from "@/lib/route";
import { createGroup } from "@/server/follows";

/** Nouveau groupe parmi mes gens : { name, usernames }. */
export const POST = writeRoute(async ({ viewer, body }) => createGroup(viewer, body));
