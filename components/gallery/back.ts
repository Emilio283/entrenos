type Browser = {
  location: { origin: string };
  navigation?: {
    currentEntry: { index: number } | null;
    entries: () => { url?: string | null }[];
  };
};

export function canGoBack({ location, navigation }: Browser) {
  if (!navigation?.currentEntry) return false;
  const previous = navigation.entries()[navigation.currentEntry.index - 1]?.url;
  if (!previous) return false;
  const { origin, pathname } = new URL(previous);
  return origin === location.origin && (pathname === "/" || pathname.startsWith("/g/"));
}

export function albumRoute(
  group: string, query: URLSearchParams, months: string[], history: { id: string }[],
  profile?: string, defaultMonth?: string,
) {
  const root = "/g/" + encodeURIComponent(group);
  const validMonth = (value: string | null) => value && months.includes(value) ? value : undefined;
  const month = validMonth(query.get("month")) ?? defaultMonth;
  const person = history.find(member => member.id === query.get("person"))?.id;
  const gallery = profile ? validMonth(query.get("gallery")) : month;
  const filters = new URLSearchParams();
  if (gallery) filters.set("month", gallery);
  if (person) filters.set("person", person);
  const back = profile && gallery ? root + "/galeria?" + filters : root;
  if (gallery) filters.set("gallery", gallery);
  if (month) filters.set("month", month);
  return { month, person, back, profileQuery: filters.toString() };
}
