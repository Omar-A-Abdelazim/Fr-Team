const pad = (n: number) => String(n).padStart(2, "0");

export const dateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const timeValue = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** "Sat 6 Dec, 09:00" in the viewer's local time. */
export function formatWhen(iso: string | Date) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const wd = d.toLocaleDateString("en-GB", { weekday: "short" });
  const dm = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${wd} ${dm}, ${timeValue(d)}`;
}

/** Live-friendly countdown: "in 2 days", "in 3 h 20 min", "in 4 min 05 s", "any moment now". */
export function countdown(iso: string, now: number) {
  const s = Math.round((new Date(iso).getTime() - now) / 1000);
  if (s <= 0) return "any moment now";
  if (s < 3600) return s < 60 ? `in ${s} s` : `in ${Math.floor(s / 60)} min ${pad(s % 60)} s`;
  if (s < 86400) return `in ${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  const days = Math.floor(s / 86400);
  return `in ${days} ${days === 1 ? "day" : "days"}`;
}
