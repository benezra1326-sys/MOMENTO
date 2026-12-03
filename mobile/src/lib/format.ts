/** Dates en français, dans le fuseau du Moment. */
function parts(iso: string, timeZone: string) {
  const d = new Date(iso);
  const fmt = (o: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat("fr-FR", { timeZone, ...o }).format(d);
    } catch {
      return new Intl.DateTimeFormat("fr-FR", o).format(d);
    }
  };
  return { fmt, d };
}

function dayKey(d: Date, timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function formatTime(iso: string, timeZone = "Europe/Madrid") {
  return parts(iso, timeZone).fmt({ hour: "numeric", minute: "2-digit" }).replace(":", " h ");
}

/** « Aujourd'hui · 20 h 30 », « Demain · 19 h », « sam. 6 déc. · 21 h ». */
export function formatWhen(iso: string, timeZone = "Europe/Madrid") {
  const { fmt, d } = parts(iso, timeZone);
  const today = dayKey(new Date(), timeZone);
  const tomorrow = dayKey(new Date(Date.now() + 86400000), timeZone);
  const key = dayKey(d, timeZone);
  const time = fmt({ hour: "numeric", minute: "2-digit" }).replace(":", " h ").replace(" h 00", " h");
  const day = key === today ? "Aujourd'hui" : key === tomorrow ? "Demain" : fmt({ weekday: "short", day: "numeric", month: "short" });
  return `${day} · ${time}`;
}

export function formatDayLabel(isoDate: string) {
  const d = new Date(`${isoDate}T12:00:00`);
  const today = localDate(new Date());
  const tomorrow = localDate(new Date(Date.now() + 86400000));
  if (isoDate === today) return "Aujourd'hui";
  if (isoDate === tomorrow) return "Demain";
  return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" }).format(d);
}

/** AAAA-MM-JJ dans le fuseau de l'appareil. */
export function localDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Madrid";
  } catch {
    return "Europe/Madrid";
  }
}

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return `il y a ${Math.floor(s / 86400)} j`;
}

export function spotsText(spotsLeft: number) {
  if (spotsLeft <= 0) return "Complet";
  return spotsLeft === 1 ? "1 place" : `${spotsLeft} places`;
}

/** Bloc date des tickets : « VEN 4 » et « 19:30 », dans le fuseau du Moment. */
export function ticketDate(iso: string, timeZone = "Europe/Madrid") {
  const { fmt } = parts(iso, timeZone);
  const day = `${fmt({ weekday: "short" }).replace(".", "").toUpperCase()} ${fmt({ day: "numeric" })}`;
  const time = fmt({ hour: "2-digit", minute: "2-digit" });
  return { day, time };
}
