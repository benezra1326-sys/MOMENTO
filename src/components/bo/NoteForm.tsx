"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function NoteForm({ url }: { url: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        setBusy(true);
        const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "note", reason: text }) });
        setBusy(false);
        if (res.ok) {
          setText("");
          router.refresh();
        }
      }}
    >
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={500} placeholder="Ajouter une note…" className="input min-h-0 py-2" aria-label="Note interne" />
      <button className="btn-secondary mt-2 min-h-9 px-3 text-sm" disabled={busy || !text.trim()}>{busy ? "…" : "Enregistrer la note"}</button>
    </form>
  );
}
