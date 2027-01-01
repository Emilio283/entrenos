import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { currentPlace, GroupList, positionMark, Sidebar, travelDirection } from "./sidebar";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "11", name: "Club 11", me: { id: "me", name: "Ana" } }),
}));

const groups = Array.from({ length: 12 }, (_, i) => ({
  id: String(i), name: "Club " + i, members: [], admin: true,
}));

it("marks only my own profile or the current group when moving between profiles", () => {
  const initial = { groups, creator: true };
  for (const person of ["me", "friend", "another", "me"]) {
    const place = currentPlace(["personas", person], "me");
    const html = renderToStaticMarkup(<Sidebar initial={initial} place={place} />);
    const marked = html.match(/<a [^>]*aria-current="page"[^>]*>/g);
    expect(marked).toHaveLength(1);
    expect(marked?.[0]).toContain(person === "me" ? 'href="/g/11/personas/me"' : 'href="/g/11"');
    expect(html.includes('data-group-active="page"')).toBe(person !== "me");
  }
});

it.each([true, false])("uses creator permission independently of admin status (%s)", creator => {
  const html = renderToStaticMarkup(<GroupList menu={{ groups, creator }} limit={4} place="home" />);
  expect(html.includes("New group")).toBe(creator);
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  expect(html).toMatch(/aria-current="page"[^>]*>.*Club 11/);
  expect(html).not.toContain('href="/g/11"');
  expect(html).toContain('href="/g/0"');
  expect(html).toContain('aria-expanded="false"');
});

it.each(["settings", "profile", "create", "bell", "people"] as const)("marks the group only in its own section (%s)", place => {
  const html = renderToStaticMarkup(<GroupList menu={{ groups, creator: true }} limit={4} place={place} />);
  expect(html.includes('aria-current="page"')).toBe(place === "people" || place === "create");
  expect(html).toContain('href="/g/11"');
});

it.each([
  ["", "/g/one", "", 0],
  ["/g/one", "/g/one/hoy", "", 1],
  ["/g/one/hoy", "/g/one/hoy", "", 0],
  ["/g/one/hoy", "/g/one", "", -1],
  ["/g/one", "/g/two", "", 1],
  ["/g/one/galeria", "/g/one/hoy", "/g/one/hoy", -1],
  ["/g/one/ajustes", "/g/one/personas/me", "/g/one/personas/me", -1],
] as const)("moves from %s to %s with history destination %s", (from, to, destination, expected) => {
  expect(travelDirection(from, to, destination)).toBe(expected);
});

it("distinguishes Forward from Back even when returning to a group root", () => {
  const root = "/g/one";
  expect(travelDirection(root, root + "/hoy", root + "/hoy", true)).toBe(1);
  expect(travelDirection(root + "/hoy", root, root, true)).toBe(1);
  expect(travelDirection(root + "/hoy", root, root, false)).toBe(-1);
});

it("reveals a positioned marker, follows scrolling without lag and clips both list edges", () => {
  const values = new Map<string, string>();
  const style = {
    setProperty: (key: string, value: string) => values.set(key, value),
  } as unknown as CSSStyleDeclaration;
  const reveals: string[][] = [];
  const mark = { style, set hidden(value: boolean) {
    if (!value) reveals.push([values.get("--start")!, values.get("--position")!]);
  } };
  const bounds = { top: 100, bottom: 200 };
  positionMark(mark, 100, undefined, { top: 100, bottom: 144 }, bounds, false);
  positionMark(mark, 146, 100, { top: 146, bottom: 190 }, bounds, false);
  expect(reveals).toEqual([["100px", "100px"], ["100px", "146px"]]);
  positionMark(mark, 90, 146, { top: 90, bottom: 134 }, bounds, true);
  expect(style.transition).toBe("none");
  expect(style.clipPath).toBe("inset(10px 0 0px)");
  positionMark(mark, 166, 90, { top: 166, bottom: 210 }, bounds, true);
  expect(style.clipPath).toBe("inset(0px 0 10px)");
  positionMark(mark, 240, 166, { top: 240, bottom: 284 }, null, false);
  expect(style.transition).toBe("");
  expect(style.clipPath).toBe("");
});
