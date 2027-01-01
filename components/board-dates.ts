import { addDays } from "@/lib/data";
import type { es } from "@/lib/text/es";

export function localToday() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayLabel(date: string, today: string, t: typeof es, locale: string) {
  if (date === today) return t.today;
  if (date === addDays(today, -1)) return t.yesterday;
  const text = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
  return text[0].toUpperCase() + text.slice(1);
}
