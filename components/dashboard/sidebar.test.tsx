import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { GroupList } from "./sidebar";

vi.mock("../group/context", () => ({ useGroup: () => ({ id: "11" }) }));

const groups = Array.from({ length: 12 }, (_, i) => ({
  id: String(i), name: "Club " + i, photo: null, members: [], admin: true,
}));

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
