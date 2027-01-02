import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DayPost, needsTwoLines } from "./post";
import s from "./day.module.css";

const history = ["Damián", "Jano"].map((name, i) => ({ name, id: String(i), joined: true, photo: null }));
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "club", me: { id: "other" }, history, types: [], today: "2027-01-01" }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

function header(desktop = false) {
  const post = {
    id: "a", type: "gym", date: "2027-01-01", createdAt: "2027-01-01T12:30:00Z",
    mine: false, people: ["0", "1"], photos: [], notes: [],
  };
  return renderToStaticMarkup(<DayPost post={post} desktop={desktop} timeZone="UTC" open={vi.fn()} onEdit={vi.fn()} />);
}

it("sends both Activity layouts before hydration with one CSS-visible set of links", () => {
  const html = header();
  expect(html).toContain('class="' + s.details + '"');
  expect(html).toContain('class="' + s.names + '"');
  expect(html.match(/<time /g)).toHaveLength(2);
  for (const person of history) expect(html.split('/personas/' + person.id + '"')).toHaveLength(3);
  const css = readFileSync("components/day/day.module.css", "utf8");
  expect(css).toMatch(/@media \(width < 480px\)\s*\{[^}]*min-height: 44px;\s*\}\s*\.row > \.details ~ \.names, \.row > \.details ~ small \{ display: none;/);
  expect(css).toMatch(/@media \(width >= 480px\)\s*\{\s*\.details \{ display: none;/);
});

it("keeps only the original dashboard header on the server", () => {
  const html = header(true);
  expect(html).not.toContain('class="' + s.details + '"');
  expect(html.match(/<time /g)).toHaveLength(1);
});

it("uses the available space for both names and type with time, including when widening again", () => {
  const names = { scrollWidth: 120, clientWidth: 58 };
  const info = { scrollWidth: 121, clientWidth: 121 };
  const row = {
    dataset: {},
    querySelector(selector: string) {
      expect(row.dataset).toHaveProperty("measuring");
      return selector === "." + s.names ? names : info;
    },
  } as unknown as HTMLElement;
  expect(needsTwoLines(row)).toBe(true);
  names.clientWidth = 120;
  expect(needsTwoLines(row)).toBe(false);
  info.scrollWidth = 122;
  expect(needsTwoLines(row)).toBe(true);
  expect(row.dataset).not.toHaveProperty("measuring");
});
