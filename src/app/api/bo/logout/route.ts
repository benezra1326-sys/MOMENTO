import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/api";
import { closeBo } from "@/server/bo/auth";

/** POST /api/bo/logout : ferme le back-office (la session Upclose reste ouverte). */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
  } catch {
    return new NextResponse("Origine refusée", { status: 403 });
  }
  await closeBo();
  return NextResponse.redirect(new URL("/bo/connexion", req.url), 303);
}
