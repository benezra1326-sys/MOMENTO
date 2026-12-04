import { AuthShell } from "@/components/bo/AuthShell";
import { ForgotForm } from "@/components/bo/ResetForms";

export const metadata = { title: "Mot de passe oublié" };

export default function BoForgot() {
  return (
    <AuthShell title="Mot de passe oublié">
      <ForgotForm />
    </AuthShell>
  );
}
