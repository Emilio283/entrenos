import { es } from "./text/es";

export function linkMetadata(kind: keyof typeof es.preview) {
  const title = es.brand;
  const description = es.preview[kind];
  const images = [{ url: "/preview/" + kind, width: 1200, height: 630, alt: description }];
  return { title, description, openGraph: { title, description, images } };
}
