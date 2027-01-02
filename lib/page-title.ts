import { preferences } from "./preferences";
import { text } from "./text";

export async function pageTitle(name: (t: (typeof text)["es"]) => string) {
  const t = text[(await preferences()).language];
  return { title: name(t) + " · " + t.brand };
}
