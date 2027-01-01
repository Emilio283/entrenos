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

it.each([["es", "Actividad"], ["en", "Activity"]] as const)(
  "keeps the activity and gallery links visible beside long group names in %s", (language, activity) => {
    const header = renderToStaticMarkup(<LanguageProvider language={language} theme={null}>
      <Navigation posts={[]} />
    </LanguageProvider>).split("</header>")[0];
    expect(header).toContain("Very long group name");
    expect(header).toContain('href="/g/club/hoy">' + activity + "</a>");
    expect(header).not.toMatch(/>Hoy<|>Today</);
    for (const page of ["hoy", "galeria"]) {
      const link = header.match(new RegExp('<a [^>]*href="/g/club/' + page + '"[^>]*>'))?.[0];
      expect(link).toBeDefined();
      expect(link).not.toMatch(/hidden|display:none|members/);
    }
    const css = readFileSync(new URL("../group/header.module.css", import.meta.url), "utf8");
    expect(css).not.toMatch(/\.camera[^{]*>\s*a\s*\{[^}]*display:\s*none/);
    expect(css).toContain("text-overflow: ellipsis");
    expect(css).toContain(".camera.camera > a { flex: none; white-space: nowrap; }");
    const camera = readFileSync(new URL("./screen.module.css", import.meta.url), "utf8");
    expect(camera).toMatch(/\.link,[^{]*\{[^}]*display:\s*flex/);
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
