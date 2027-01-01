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
