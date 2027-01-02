import { en } from "./text/en";
import { es } from "./text/es";

export type PreviewKind = keyof typeof es.preview;

export function linkMetadata(kind: PreviewKind, lang?: string | string[]) {
  const copy = lang === "en" ? en : es;
  const title = copy.brand;
  const description = copy.preview[kind];
  const url = (lang === "en" ? "/preview/en/" : "/preview/") + kind;
  const images = [{ url, width: 1200, height: 630, alt: description }];
  return { title, description, openGraph: { title, description, images } };
}
