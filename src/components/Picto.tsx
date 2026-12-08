import { useId } from "react";

/**
 * Pictos Upclose : remplacent les emojis. Trait arrondi de 1,7 sur une grille de 24 (comme les branches du U)
 * et un seul élément en couleur, le dégradé corail vers violet du logo (classe « a » : plein, « as » : trait).
 */
const P: Record<string, string> = {
  drinks: '<path d="M5 5h14l-7 8.5zM12 13.5V19.5M8.5 19.5h7"/><circle class="a" cx="15.3" cy="7.6" r="1.9"/>',
  dinner: '<path d="M4 4v4.5a1.6 1.6 0 0 0 3.2 0V4M5.6 9v11M20 4c-1.6 1-2.2 3.2-2.2 6.5H20V20"/><circle cx="12.6" cy="12" r="4.6"/><circle class="a" cx="12.6" cy="12" r="1.9"/>',
  coffee: '<path d="M5 9.5h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h1.4a2.4 2.4 0 0 1 0 4.8H16M4 21.5h14"/><path class="as" d="M9 6.8c0-1.3 1.4-1.6 1.4-3.2M12.6 6.8c0-1.3 1.4-1.6 1.4-3.2"/>',
  sunset: '<path d="M3 16h18M7 19.5h10M12 4.5v2.2M5.3 8.3l1.5 1.5M18.7 8.3l-1.5 1.5"/><path class="a" d="M7 16a5 5 0 0 1 10 0z"/>',
  party: '<path d="M12 2.5V7"/><circle cx="12" cy="13" r="6"/><path d="M6 13h12M12 7c-2.3 2.3-2.3 9.7 0 12M12 7c2.3 2.3 2.3 9.7 0 12"/><path class="a" d="m19.5 2.5.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"/>',
  walk: '<path d="M5 19.5c3.5 0 3.5-4.5 7-4.5s3.5-4.5 7-4.5"/><circle cx="5" cy="19.5" r="1.2"/><path d="M18.8 10.5V8.2"/><circle class="a" cx="18.8" cy="5.8" r="2.4"/>',
  sport: '<ellipse cx="14.6" cy="9.4" rx="5.3" ry="5.6" transform="rotate(45 14.6 9.4)"/><path d="M10.8 13.2 4 20"/><circle class="a" cx="6.4" cy="7" r="2.3"/>',
  boat: '<path d="M3.5 16.5h17L18 20H6zM12 3v13.5M11 7.5 6.5 14.5H11"/><path class="a" d="M13 4.5 18.5 14.5H13z"/>',
  brunch: '<path d="M3 20.5h18M5.5 17h13M6 13.5h12M6.5 10h11"/><rect class="a" x="9.7" y="5.2" width="4.6" height="3.3" rx="1.2"/>',
  gallery: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="m4 17 5-5 4 4 2-2 5 5"/><circle class="a" cx="15.5" cy="8.6" r="1.9"/>',
  culture: '<path d="M9 18.2V6.2l10-2.2v12"/><circle cx="7" cy="18.2" r="2.1"/><circle class="a" cx="17" cy="16" r="2.3"/>',
  travel: '<path d="M21 3 3 10.5l7 2.5 2.5 7zM10 13 21 3"/><circle class="a" cx="5.5" cy="18.5" r="1.8"/>',
  networking: '<path d="M4 4.5h9a2 2 0 0 1 2 2V11a2 2 0 0 1-2 2H8.5L5.5 15.5V13H4a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z"/><path class="a" d="M15 9.5h5a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-1v2.5L16.3 17H15a2 2 0 0 1-2-2v-3.5a2 2 0 0 1 2-2z"/>',
  date: '<path class="a" d="M12 7.39A5.5 5.5 0 0 1 12 16.61 5.5 5.5 0 0 1 12 7.39z"/><circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>',
  adult: '<path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z"/><path class="a" d="m17 3 .7 1.5 1.5.7-1.5.7L17 7.4l-.7-1.5-1.5-.7 1.5-.7z"/>',
  other: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="8.6" cy="8.6" r=".9" fill="currentColor"/><circle cx="15.4" cy="15.4" r=".9" fill="currentColor"/><circle class="a" cx="12" cy="12" r="1.9"/>',
  morning: '<path d="M3 17h18M7.5 17a4.5 4.5 0 0 1 9 0M12 4v3M9.8 8.6 12 6.6l2.2 2"/><circle class="a" cx="12" cy="17" r="1.5"/>',
  lunch: '<path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/><circle class="a" cx="12" cy="12" r="4.4"/>',
  afternoon: '<circle class="a" cx="9" cy="9" r="3.6"/><path d="M8 19.5h9.5a3.5 3.5 0 0 0 0-7 4.8 4.8 0 0 0-8.9 1.4A2.8 2.8 0 0 0 8 19.5z"/>',
  evening: '<path class="a" d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z"/>',
  day: '<rect x="4" y="5.5" width="16" height="14.5" rx="3.5"/><path d="M8.5 3.5v4M15.5 3.5v4M4 10.5h16"/><circle class="a" cx="12" cy="15" r="2"/>',
  home: '<path d="M4 11 12 4.5 20 11v8.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/><circle class="a" cx="12" cy="12" r="1.8"/>',
  ticket: '<path d="M4 7.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V10a2 2 0 0 0 0 4v2.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V14a2 2 0 0 0 0-4z"/><path d="M14.5 6v1.5M14.5 11v2M14.5 16.5V18"/><circle class="a" cx="9.5" cy="12" r="1.8"/>',
  profile: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5"/><circle class="a" cx="18.5" cy="5" r="1.7"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4"/><circle class="a" cx="18" cy="5.5" r="2"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m14.8 9.2-1.6 4-4 1.6 1.6-4z"/><circle class="a" cx="12" cy="12" r="1.3"/>',
  tomorrow: '<path d="M3 17h18M7.5 17a4.5 4.5 0 0 1 9 0"/><path class="a" d="M12 4.5v5M9.5 7l2.5 2.5L14.5 7" style="fill:none;stroke:url(#G)"/>',
  weekend: '<path d="M4 18.5h16M6 18.5V12a6 6 0 0 1 12 0v6.5"/><path class="a" d="m12 6.2 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z"/>',
};

export const pictoKeys = Object.keys(P);

export function Picto({ name, size = 24, className = "", accent = true, strokeWidth = 1.5 }: { name: string; size?: number; className?: string; accent?: boolean; strokeWidth?: number }) {
  const id = useId().replace(/:/g, "");
  const body = (P[name] ?? P.date).replace(/url\(#G\)/g, `url(#g${id})`).replace(/class="a"/g, accent ? `fill="url(#g${id})" stroke="none"` : `fill="none" stroke="none"`).replace(/class="as"/g, `stroke="url(#g${id})"`);
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      className={`picto shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{
        __html: `<defs><linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d98a7e"/><stop offset=".55" stop-color="#b8607c"/><stop offset="1" stop-color="#a593cf"/></linearGradient></defs>${body}`,
      }}
    />
  );
}
