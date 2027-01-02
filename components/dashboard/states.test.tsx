import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import Loading from "@/app/loading";
import GroupLoading from "@/app/g/[group]/loading";
import NotFound from "@/app/not-found";
import { EmptyGroup } from "../empty-group";
import { counter } from "../logo";

it("shows the same 52px mark and keeps each state's action", () => {
  const loading = render(<Loading />);
  const missing = render(<NotFound />);
  const empty = render(<EmptyGroup add={vi.fn()} />);
  for (const state of [loading, missing, empty]) {
    expect(state).toContain('width="52" height="52"');
    expect(state.split(counter)).toHaveLength(state === loading ? 4 : 2);
  }
  expect(loading.match(/role="status"/g)).toHaveLength(1);
  expect(loading.match(/Loading…/g)).toHaveLength(1);
  const group = render(<GroupLoading />);
  expect(group).toContain('width="28" height="28"');
  expect(group).toContain("min-height:100dvh");
  expect(group.match(/Loading…/g)).toHaveLength(1);
  expect(missing).toContain('href="/"');
  expect(empty).toContain("<button");
});

it("delays the sign and only flips its two halves when motion is allowed", () => {
  const css = readFileSync(new URL("../ui/loading.module.css", import.meta.url), "utf8");
  expect(css).toContain("reveal 0s 300ms backwards");
  const motion = css.split("@media (prefers-reduced-motion: no-preference)")[1];
  expect(motion).toContain("lift 1680ms");
  expect(motion).toContain("land 1680ms");
});
