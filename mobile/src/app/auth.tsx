import { Redirect } from "expo-router";
import { useAuth } from "@/lib/auth";

/** Adresse de retour des connexions Google/Facebook : la suite est gérée par l'écran de connexion. */
export default function AuthReturn() {
  const { status } = useAuth();
  return <Redirect href={status === "signedIn" ? "/" : "/connexion"} />;
}
