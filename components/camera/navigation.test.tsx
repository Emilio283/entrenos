import { useEffect } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "../language";
import { Navigation } from "./navigation";
import { GroupHeader, PhoneHeader } from "../group/header";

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
      for (const attribute of ['width="22"', 'height="22"', 'stroke-width="1.75"', 'stroke="currentColor"', 'aria-hidden="true"']) {
        expect(link?.[2]).toContain(attribute);
      }
    }
    const css = readFileSync(new URL("../groups/groups.module.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.phone a\s*\{[^}]*width: 44px;[^}]*min-height: 44px;/);
    expect(css).toMatch(/\.phone b\s*\{[^}]*text-overflow: ellipsis;/);
  });

it.each([["camera and activity", PhoneHeader], ["gallery", GroupHeader]])("records the group visit from %s without opening a picker", (_, Header) => {
  const setItem = vi.fn();
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  vi.stubGlobal("localStorage", { setItem });
  vi.mocked(useEffect).mockImplementationOnce(run => { run(); });
  try {
    expect(renderToStaticMarkup(<Header />)).not.toContain("<dialog");
    expect(setItem).toHaveBeenCalledWith("visit:me:club", expect.stringMatching(/^\d+$/));
  } finally {
    vi.mocked(useEffect).mockReset();
    vi.unstubAllGlobals();
  }
});

it.each([PhoneHeader, GroupHeader])("skips the hidden phone menu and visit on desktop", Header => {
  const setItem = vi.fn();
  const fetch = vi.fn();
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  vi.stubGlobal("localStorage", { setItem });
  vi.stubGlobal("fetch", fetch);
  vi.mocked(useEffect).mockImplementationOnce(run => { run(); }).mockImplementationOnce(run => { run(); });
  try {
    renderToStaticMarkup(<Header />);
    expect(setItem).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.mocked(useEffect).mockReset();
    vi.unstubAllGlobals();
  }
});
