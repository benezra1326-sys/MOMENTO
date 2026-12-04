import { readRoute } from "@/lib/route";
import { peopleOfMoment } from "@/server/follows";

/** Les gens présents à un Moment que j'ai vécu, avec « Suivre ». */
export const GET = readRoute<{ id: string }>(async ({ viewer, params }) => peopleOfMoment(viewer, params.id));
