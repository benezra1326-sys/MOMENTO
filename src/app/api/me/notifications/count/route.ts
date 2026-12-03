import { readRoute } from "@/lib/route";
import { requireActive } from "@/lib/auth";
import { unreadCount } from "@/server/notifications";

/** Nombre de notifications non lues : la pastille se met à jour sans recharger la page. */
export const GET = readRoute(async ({ viewer }) => ({ count: await unreadCount(requireActive(viewer).id) }));
