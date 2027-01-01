import { useEffect } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "../language";
import { Navigation } from "./navigation";
import { GroupTitle } from "../group/header";

vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useEffect: vi.fn(),
}));

const me = { id: "me", name: "Ana", joined: true, photo: null };
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "club", name: "Very long group name ".repeat(5), me, members: [me], today: "2027-01-01" }),
}));
vi.mock("@/app/g/[group]/admin/actions", () => ({ enterGroup: vi.fn() }));

it.each([["es", "Actividad", "Galería"], ["en", "Activity", "Gallery"]] as const)(
  "keeps the bell, activity and gallery icons in order beside long group names in %s", (language, activity, gallery) => {
    const header = renderToStaticMarkup(<LanguageProvider language={language} theme={null}>
      <Navigation posts={[]} />
    </LanguageProvider>).split("</header>")[0];
    expect(header).toContain("Very long group name");
    expect(header).not.toMatch(/>(Hoy|Today|Actividad|Activity)</);
    expect(header).toMatch(/lucide-bell.*lucide-gallery-vertical.*lucide-grid-2x2/);
    for (const [page, label] of [["hoy", activity], ["galeria", gallery]]) {
      const link = header.match(new RegExp('(<a [^>]*href="/g/club/' + page + '"[^>]*>)(<svg [^>]*>)'));
      expect(link?.[1]).toContain('aria-label="' + label + '"');
      expect(link?.[1]).not.toMatch(/hidden|display:none|members/);
      for (const attribute of ['width="22"', 'height="22"', 'stroke-width="1.75"', 'stroke="var(--secondary-text)"', 'aria-hidden="true"']) {
        expect(link?.[2]).toContain(attribute);
      }
    }
    const css = readFileSync(new URL("../group/header.module.css", import.meta.url), "utf8");
    expect(css).not.toMatch(/\.camera[^{]*>\s*a\s*\{[^}]*display:\s*none/);
    expect(css).toContain("text-overflow: ellipsis");
    expect(css).toContain(".camera.camera > a { flex: none; white-space: nowrap; }");
    const camera = readFileSync(new URL("./screen.module.css", import.meta.url), "utf8");
    expect(camera).toMatch(/\.link,[^{]*\{[^}]*display:\s*flex[^}]*min-height: 44px[^}]*min-width: 44px/);
  });

it.each(["Actividad", "Galería"])("records the group visit from %s without opening a picker", title => {
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { setItem });
  vi.mocked(useEffect).mockImplementationOnce(run => { run(); });
  try {
    expect(renderToStaticMarkup(<GroupTitle>{title}</GroupTitle>)).toBe("<h1>" + title + "</h1>");
    expect(setItem).toHaveBeenCalledWith("visit:me:club", expect.stringMatching(/^\d+$/));
  } finally {
    vi.mocked(useEffect).mockReset();
    vi.unstubAllGlobals();
  }
});
