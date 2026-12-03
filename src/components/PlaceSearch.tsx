"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import { api } from "@/lib/client";
import type { PlaceHit } from "@/server/places";
import { useT } from "./I18nProvider";

/**
 * Champ « Nom du lieu » avec suggestions de lieux réels (OpenStreetMap) :
 * choisir une suggestion remplit le nom, le quartier, l'adresse et le point exact sur la carte.
 */
export function PlaceSearch({
  id,
  value,
  city,
  picked,
  onType,
  onPick,
  placeholder,
  describedBy,
}: {
  id: string;
  value: string;
  city: string;
  picked: boolean;
  onType: (v: string) => void;
  onPick: (p: PlaceHit) => void;
  placeholder?: string;
  describedBy?: string;
}) {
  const t = useT();
  const listId = useId();
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current || value.trim().length < 2) {
      setHits([]);
      return;
    }
    const h = setTimeout(async () => {
      setBusy(true);
      const res = await api<PlaceHit[]>(`/api/places?q=${encodeURIComponent(value)}&city=${encodeURIComponent(city)}`);
      setBusy(false);
      if (res.ok) {
        setHits(res.data);
        setOpen(true);
        setActive(-1);
      }
    }, 280);
    return () => clearTimeout(h);
  }, [value, city]);

  function choose(p: PlaceHit) {
    typed.current = false;
    setOpen(false);
    setHits([]);
    onPick(p);
  }

  return (
    <div className="relative">
      <div className="relative">
        <input
          id={id}
          className="input pr-11"
          value={value}
          autoComplete="off"
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-describedby={describedBy}
          placeholder={placeholder}
          onChange={(e) => {
            typed.current = true;
            onType(e.target.value);
          }}
          onFocus={() => hits.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!open || !hits.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(hits.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              choose(hits[active]);
            } else if (e.key === "Escape") setOpen(false);
          }}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center" aria-hidden>
          {busy ? <Loader2 size={18} className="animate-spin text-muted" /> : <MapPin size={18} className={picked ? "text-coral" : "text-muted"} />}
        </span>
      </div>
      {picked && <p className="mt-1.5 text-xs font-semibold text-coral">{t("Lieu trouvé sur la carte")}</p>}
      {open && hits.length > 0 && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-2xl bg-paper text-night shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
          {hits.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(p)}
                className={`flex w-full items-start gap-3 px-3.5 py-2.5 text-left ${i === active ? "bg-paper-2" : "hover:bg-paper-2"}`}
              >
                <span className="icon-tile mt-0.5 h-8 w-8" aria-hidden><MapPin size={15} /></span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{p.name}</span>
                  {p.label && <span className="block truncate text-[13px] text-paper-muted">{p.label}</span>}
                </span>
              </button>
            </li>
          ))}
          <li className="px-3.5 py-1.5 text-[11px] text-paper-muted">© OpenStreetMap</li>
        </ul>
      )}
    </div>
  );
}
