import { router } from "expo-router";
import { ApiError } from "./api";

/** Le serveur exige un profil certifié pour publier, rejoindre ou accepter : on ouvre directement le parcours. */
export function handleCertification(e: unknown): boolean {
  if (e instanceof ApiError && e.code === "CERTIFICATION_REQUIRED") {
    router.push("/certification");
    return true;
  }
  return false;
}
