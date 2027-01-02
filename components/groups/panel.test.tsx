import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Panel } from "./panel";

vi.mock("../group/context", () => ({ useGroup: () => ({ id: "one" }) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({ enterGroup: vi.fn() }));

const groups = [
  { id: "one", name: "Gym", photo: null, admin: true, members: [] },
  { id: "two", name: "Run", photo: null, admin: false, members: [] },
];

it.each([true, false])("uses one full phone page with distinct camera and people links, creator %s", creator => {
  const html = render(<Panel phone menu={{ groups, creation: creator ? "open" : "none" }} close={vi.fn()} />);
  expect(html.match(/<dialog/g)).toHaveLength(1);
  expect(html).toContain('data-kind="full"');
  expect(html).toContain("lucide-arrow-left");
  expect(html).not.toContain("lucide-pencil");
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  for (const { id } of groups) {
    expect(html).toContain('href="/g/' + id + '"');
    expect(html).toContain('href="/g/' + id + '/admin?view=people"');
  }
  expect(html.includes("lucide-plus")).toBe(creator);
});

it("does not mount a dialog or editor before opening", () => {
  const html = render(<Panel phone open={false} menu={{ groups, creation: "open" }} close={vi.fn()} />);
  expect(html).not.toMatch(/<dialog|<form/);
});

it.each(["./panel.module.css", "../group/header.module.css"])("enters 18px and removes the empty surface immediately in %s", file => {
  const css = readFileSync(new URL(file, import.meta.url), "utf8");
  expect(css).toMatch(/dialog\[data-kind=full\]:not\(\[open\]\)\s*\{\s*transition: none/);
  expect(css).toMatch(/prefers-reduced-motion: no-preference\)\s*\{\s*@starting-style\s*\{[^{}]+\[open\]\s*\{\s*transform: translateX\(18px\)/);
});
