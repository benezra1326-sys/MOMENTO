import { redirect } from "next/navigation";

/** Ancienne page « Personnes pour toi » : remplacée par « Moments pour toi » (2026-12-04). */
export default function OldPeoplePage() {
  redirect("/pour-toi");
}
