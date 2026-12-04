import { redirect } from "next/navigation";
import { boViewer } from "@/server/bo/auth";
import { AuthShell } from "@/components/bo/AuthShell";
import { LoginForm } from "@/components/bo/LoginForm";

export const metadata = { title: "Connexion" };
export const dynamic = "force-dynamic";

export default async function BoLogin() {
  if (await boViewer()) redirect("/bo");
  return <AuthShell title="Connexion"><LoginForm /></AuthShell>;
}
