import { redirect } from "next/navigation";
import { boViewer } from "@/server/bo/auth";
import { LoginForm } from "@/components/bo/LoginForm";

export const metadata = { title: "Connexion" };
export const dynamic = "force-dynamic";

export default async function BoLogin() {
  if (await boViewer()) redirect("/bo");
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="h-10 w-10 rounded-xl bg-signature" aria-hidden />
        <div><div className="font-display text-2xl font-bold">Upclose</div><div className="text-sm text-muted">Back-office, accès réservé</div></div>
      </div>
      <div className="rounded-3xl bg-surface p-6">
        <h1 className="mb-5 font-display text-2xl font-bold">Connexion</h1>
        <LoginForm />
      </div>
    </div>
  );
}
