export function workoutTime(locale: string, timeZone?: string) {
  return new Intl.DateTimeFormat(locale, {
    timeStyle: "short", timeZone, hourCycle: locale.startsWith("es") ? "h23" : undefined,
  });
}
