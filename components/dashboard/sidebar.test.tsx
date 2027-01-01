import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { currentPlace, GroupList, Sidebar, travelDirection } from "./sidebar";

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
