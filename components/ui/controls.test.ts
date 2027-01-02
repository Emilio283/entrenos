import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./controls.module.css", import.meta.url), "utf8");

it("reserves viewer controls while allowing a custom undo inset", () => {
  expect(css).toMatch(/dialog[^{}]*> \.queue\s*\{[^}]*72px/);
  expect(css).toContain("var(--undo-bottom,");
});

it("keeps group overflow text out of the avatar circles", () => {
  expect(css).toMatch(/\.faces.* b\s*\{[^}]*all: unset/);
});

it("uses the destructive label colour for the icon too", () => {
  expect(css).toMatch(/\.item:has\([^{}]+\)\s*\{[^}]*--item-icon: currentColor/);
  expect(css).toContain("color: var(--item-icon, var(--secondary-text))");
});

it("keeps tabular digits when controls reset their font", () => {
  expect(css).toMatch(/\.button, [^{]+\{[^}]*font: inherit;[^}]*font-variant-numeric: tabular-nums/);
});

it("aligns the icon glyph without moving the button target", () => {
  expect(css).toMatch(/\.icon > svg\s*\{[^}]*translate: 0 2px/);
});

it("limits the phone wash circle to leading back and close controls", () => {
  const phone = css.split("@media (max-width: 850px)")[1];
  const rule = phone.split("}")[0];
  expect(rule).toContain("main > :first-child > .icon:first-child");
  expect(rule).toContain(":has(> :global(.lucide-arrow-left), > :global(.lucide-x))");
  expect(rule).toContain("width: 44px");
  expect(rule).toContain("height: 44px");
  expect(rule).toContain("border-radius: 50%");
  expect(rule).toContain("background: var(--wash)");
});

it("places the semibold secondary group count directly after the faces", () => {
  const rule = css.split("all: unset;")[1].split("}")[0];
  expect(rule).not.toContain("margin-left");
  expect(rule).toContain("font-weight: 600");
  expect(rule).toContain("color: var(--group-secondary-text)");
  const tokens = readFileSync(new URL("../../app/styles/tokens.css", import.meta.url), "utf8");
  expect(tokens).toContain("--group-secondary-text: light-dark(#59616a, #b8bbc0)");
});
