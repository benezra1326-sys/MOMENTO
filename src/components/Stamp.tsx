"use client";

import { useCallback, useEffect, useState } from "react";

/** Tampon « C'est noté ! » posé en travers de l'écran après une action réussie (demande, place confirmée…). */
export function useStamp() {
  const [stamp, setStamp] = useState<{ title: string; text?: string; key: number } | null>(null);
  useEffect(() => {
    if (!stamp) return;
    const id = setTimeout(() => setStamp(null), 2700);
    return () => clearTimeout(id);
  }, [stamp]);
  const show = useCallback((title: string, text?: string) => {
    setStamp({ title, text, key: Date.now() });
    try {
      navigator.vibrate?.(30);
    } catch {}
  }, []);
  const node = stamp ? (
    <div key={stamp.key} className="stamp" role="status">
      {stamp.title}
      {stamp.text && <small className="mt-1.5 block font-sans text-[13px] font-semibold text-night">{stamp.text}</small>}
    </div>
  ) : null;
  return [node, show] as const;
}
