import { expect, it } from "vitest";
import { linkMetadata } from "./preview";

it.each([
  ["group", "Invitación a un grupo", "Group invitation"],
  ["workout", "Ver un entreno", "View a workout"],
] as const)("uses separate, anonymous %s previews for explicit English links", (kind, spanish, english) => {
  for (const lang of [undefined, "es", "unknown", ["en"], "en"]) {
    const description = lang === "en" ? english : spanish;
    const url = (lang === "en" ? "/preview/en/" : "/preview/") + kind;
    expect(linkMetadata(kind, lang).openGraph).toEqual({
      title: "Entrenos", description, images: [{ url, width: 1200, height: 630, alt: description }],
    });
  }
});
