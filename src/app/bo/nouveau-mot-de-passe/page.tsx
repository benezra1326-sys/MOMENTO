import { BO_PASSWORD_MIN } from "@/server/bo/auth";
import { AuthShell } from "@/components/bo/AuthShell";
import { ResetForm } from "@/components/bo/ResetForms";

export const metadata = { title: "Nouveau mot de passe" };
export const dynamic = "force-dynamic";

export default async function BoReset({ searchParams }: { searchParams: Promise<{ jeton?: string }> }) {
  const token = (await searchParams).jeton ?? "";
  return (
    <AuthShell title="Nouveau mot de passe">
      <ResetForm token={token} min={BO_PASSWORD_MIN} />
    </AuthShell>
  );
}
