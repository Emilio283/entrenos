import { useEffect } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Navigation } from "./navigation";
import { GroupTitle } from "../group/header";

vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useEffect: vi.fn(),
}));

const me = { id: "me", name: "Ana", joined: true, photo: null };
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "club", name: "Gym", me, members: [me], today: "2027-01-01" }),
}));
vi.mock("@/app/g/[group]/admin/actions", () => ({ enterGroup: vi.fn() }));

it("keeps the Today and Gallery links visible in the phone camera header", () => {
  const header = renderToStaticMarkup(<Navigation posts={[]} />).split("</header>")[0];
  for (const page of ["hoy", "galeria"]) {
    const link = header.match(new RegExp('<a [^>]*href="/g/club/' + page + '"[^>]*>'))?.[0];
    expect(link).toBeDefined();
    expect(link).not.toMatch(/hidden|display:none|members/);
  }
  const css = readFileSync(new URL("../group/header.module.css", import.meta.url), "utf8");
  expect(css).not.toMatch(/\.camera[^{]*>\s*a\s*\{[^}]*display:\s*none/);
  const camera = readFileSync(new URL("./screen.module.css", import.meta.url), "utf8");
  expect(camera).toMatch(/\.link,[^{]*\{[^}]*display:\s*flex/);
});

it.each(["Hoy", "Galería"])("records the group visit from %s without opening a picker", title => {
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
