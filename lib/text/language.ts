import type { Language } from "../domain/types";

export function languageFor(header: string | null, choice?: Language | null): Language {
  if (choice) return choice;
  const spanish = header?.split(",").some((item) => {
    const [tag, quality] = item.toLowerCase().trim().split(/\s*;\s*q=/);
    return /^es(?:-|$)/.test(tag) && (quality === undefined || Number(quality) > 0);
  });
  return spanish ? "es" : "en";
}
