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
  const type = query.get("type");
  const originalType = profile ? query.get("galleryType") : type;
  const originalAt = query.get(profile ? "galleryAt" : "at");
  if (originalType) filters.set("type", originalType);
  if (originalAt) filters.set("at", originalAt);
  const back = profile && gallery ? root + "/galeria?" + filters : root;
  filters.delete("at");
  filters.delete("type");
  if (gallery) filters.set("gallery", gallery);
  if (originalType) filters.set("galleryType", originalType);
  if (originalAt) filters.set("galleryAt", originalAt);
  if (type) filters.set("type", type);
  if (month) filters.set("month", month);
  return { month, person, back, profileQuery: filters.toString() };
}

export function setAlbumMonth(url: URL, month: string, anchor?: string) {
  url.searchParams.set("month", month);
  if (anchor) url.searchParams.set("at", anchor);
  else url.searchParams.delete("at");
  window.history.replaceState(null, "", url);
}
