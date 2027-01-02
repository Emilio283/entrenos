import { rememberMissing } from "../image-retry";
import type { PostPhoto } from "@/lib/domain/posts";

type Sources = (string | undefined)[];

export function imageWindow(photos: (PostPhoto | undefined)[], index: number) {
  return [-1, 0, 1].map(step => {
    const photo = photos[index + step];
    return photo?.once ? undefined : photo?.id;
  });
}

export function imageLoader<T>(decode: (url: string) => Promise<T>) {
  const missing = new Set<string>();
  const cache = new Map<string, Promise<T | null>>();
  let latest = 0;
  return async (sources: Sources, show: (image: T | null) => void) => {
    const ticket = ++latest;
    const current = sources[1];
    for (const url of cache.keys()) if (!sources.includes(url)) cache.delete(url);
    for (const url of [current, sources[0], sources[2]]) {
      if (!url || cache.has(url) || missing.has(url)) continue;
      const result = decode(url).catch(() => {
        rememberMissing(missing, url);
        if (cache.get(url) === result) cache.delete(url);
        return null;
      });
      cache.set(url, result);
    }
    if (!current) return;
    const image = await (cache.get(current) ?? null);
    if (ticket === latest) show(image);
  };
}

export async function decodeImage(url: string) {
  const image = new Image();
  image.draggable = false;
  image.src = url;
  await image.decode();
  return image;
}
