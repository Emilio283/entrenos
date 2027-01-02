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

it("does not mount a dialog or editor before opening", () => {
  const html = render(<Panel open={false} menu={{ groups, creation: "open" }} close={vi.fn()} />);
  expect(html).not.toMatch(/<dialog|<form/);
});

it("enters 18px and removes the empty surface immediately in a profile", () => {
  const css = readFileSync(new URL("../group/header.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/dialog\[data-kind=full\]:not\(\[open\]\)\s*\{\s*transition: none/);
  expect(css).toMatch(/prefers-reduced-motion: no-preference\)\s*\{\s*@starting-style\s*\{[^{}]+\[open\]\s*\{\s*transform: translateX\(18px\)/);
});
