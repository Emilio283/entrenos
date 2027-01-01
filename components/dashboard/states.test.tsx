import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import Loading from "@/app/loading";
import NotFound from "@/app/not-found";
import { EmptyGroup } from "../empty-group";
import { counter } from "../logo";

it("shows the same 52px mark and keeps each state's action", () => {
  const loading = render(<Loading />);
  const missing = render(<NotFound />);
  const empty = render(<EmptyGroup add={vi.fn()} />);
  for (const state of [loading, missing, empty]) {
    expect(state).toContain('width="52" height="52"');
    expect(state.split(counter)).toHaveLength(2);
  }
  expect(loading).toContain('role="status"');
  expect(missing).toContain('href="/"');
  expect(empty).toContain("<button");
});

it("pulses only the loading mark when motion is allowed", () => {
  const css = readFileSync(new URL("../../app/styles/entry.css", import.meta.url), "utf8");
  expect(css).toMatch(/prefers-reduced-motion: no-preference\)\s*\{\s*\.brand-state\[role="status"\] svg\s*\{ animation: pulse-counter 1\.3s/);
});
