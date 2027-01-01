export function selectedDay(value: string | null, today: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "2026-01-01" || value > today) return today;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : today;
}

export function workoutTime(locale: string, timeZone?: string) {
  return new Intl.DateTimeFormat(locale, {
    timeStyle: "short", timeZone, hourCycle: locale.startsWith("es") ? "h23" : undefined,
  });
}
