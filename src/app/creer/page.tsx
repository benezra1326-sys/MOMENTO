import { redirect } from "next/navigation";

/** Le + crée directement un Moment ; les dispos s'ajoutent depuis l'onglet Dispos. */
export default function CreatePage() {
  redirect("/moments/nouveau");
}
