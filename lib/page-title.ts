import { preferences } from "./preferences";
import { text } from "./text";

// A group's name may only be passed after its page has checked who is asking.
export async function pageTitle(name: (t: (typeof text)["es"]) => string, group?: string) {
  const t = text[(await preferences()).language];
  return { title: name(t) + " · " + (group ?? t.brand) };
}
