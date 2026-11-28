import { writeRoute } from "@/lib/route";
import { updateMyPhotos } from "@/server/accounts";

export const PATCH = writeRoute(async ({ viewer, body }) => updateMyPhotos(viewer, body));
