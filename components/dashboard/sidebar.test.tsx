import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { currentPlace, GroupList, positionMark, Sidebar } from "./sidebar";
import { travelDirection } from "./travel";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "11", name: "Club 11", me: { id: "me", name: "Ana" } }),
}));

const groups = Array.from({ length: 12 }, (_, i) => ({
  id: String(i), name: "Club " + i, photo: null, members: [], admin: true,
}));

it("marks only my own profile or the current group when moving between profiles", () => {
  const initial = { groups, creation: "open" as const };
  for (const person of ["me", "friend", "another", "me"]) {
    const place = currentPlace(["personas", person], "me");
    const html = renderToStaticMarkup(<Sidebar initial={initial} place={place} />);
    const marked = html.match(/<a [^>]*aria-current="page"[^>]*>/g);
    expect(marked).toHaveLength(1);
    expect(marked?.[0]).toContain(person === "me" ? 'href="/g/11/personas/me"' : 'href="/g/11"');
    expect(html.includes('data-group-active="page"')).toBe(person !== "me");
  }
});

it.each(["open", "full", "none"] as const)("offers a new group, or says the limit is reached (%s)", creation => {
  const html = renderToStaticMarkup(<GroupList menu={{ groups, creation }} limit={4} place="home" />);
  expect(html.includes("New group")).toBe(creation === "open");
  expect(html.includes("You’ve created 5 groups.")).toBe(creation === "full");
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  expect(html).toMatch(/aria-current="page"[^>]*>.*Club 11/);
  expect(html).not.toContain('href="/g/11"');
  expect(html).toContain('href="/g/0"');
  expect(html).toContain('aria-expanded="false"');
});

it.each(["settings", "profile", "create", "bell", "people"] as const)("marks the group only in its own section (%s)", place => {
  const html = renderToStaticMarkup(<GroupList menu={{ groups, creation: "open" }} limit={4} place={place} />);
  expect(html.includes('aria-current="page"')).toBe(place === "people" || place === "create");
  expect(html).toContain('href="/g/11"');
});

it.each([
  ["", "/g/one", undefined, 0, 0],
  ["/g/one", "/g/one/hoy", 1, 2, 1],
  ["/g/one/hoy", "/g/one/hoy", 2, 3, 0],
  ["/g/one/hoy", "/g/one", 2, 2, -1],
  ["/g/one", "/g/two", 2, 3, 1],
  ["/g/one/galeria", "/g/one/hoy", 3, 2, -1],
  ["/g/one/ajustes", "/g/one/personas/me", 4, 2, -1],
  ["/g/one/hoy", "/g/one", 1, 2, 1],
  ["/g/one/hoy", "/g/one", 1, 2, -1, true],
  ["/", "/g/one", 1, 2, -1, true],
  ["/", "/g/one/admin", 1, 2, 1, true],
  ["/g/one", "/", 1, 2, 1, true],
  ["/g/one/admin", "/", 2, 2, -1, true],
] as const)("moves from %s to %s at history indices %s and %s", (from, to, start, end, expected, phone?: true) => {
  expect(travelDirection(from, to, start, end, phone)).toBe(expected);
});

it("reveals a positioned marker, follows scrolling without lag and clips both list edges", () => {
  const values = new Map<string, string>();
  const style = {
    setProperty: (key: string, value: string) => values.set(key, value),
  } as unknown as CSSStyleDeclaration;
  const reveals: string[] = [];
  const mark = { style, set hidden(value: boolean) {
    if (!value) reveals.push(values.get("--position")!);
  } };
  const bounds = { top: 100, bottom: 200 };
  positionMark(mark, 100, { top: 100, bottom: 144 }, bounds, false);
  positionMark(mark, 146, { top: 146, bottom: 190 }, bounds, false);
  expect(reveals).toEqual(["100px", "146px"]);
  positionMark(mark, 90, { top: 90, bottom: 134 }, bounds, true);
  expect(style.transition).toBe("none");
  expect(style.clipPath).toBe("inset(10px 0 0px)");
  positionMark(mark, 166, { top: 166, bottom: 210 }, bounds, true);
  expect(style.clipPath).toBe("inset(0px 0 10px)");
  positionMark(mark, 240, { top: 240, bottom: 284 }, null, false);
  expect(style.transition).toBe("");
  expect(style.clipPath).toBe("");
});
