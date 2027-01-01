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

it("keeps phone navigation icons at 44px with the shared six-pixel radius", () => {
  expect(css).toMatch(/\.icon \{[^}]*width: 44px;[^}]*height: 44px/);
  expect(css).toMatch(/\.button, [^{]+\{[^}]*border-radius: 6px/);
  expect(css).not.toContain("lucide-arrow-left");
});

it("uses one press and release timing for controls without shrinking", () => {
  const tokens = readFileSync(new URL("../../app/styles/tokens.css", import.meta.url), "utf8");
  expect(tokens).toContain("opacity: .73");
  expect(tokens).toContain("opacity: .70");
  expect(tokens).toContain("(hover: hover) and (pointer: fine)");
  for (const [key, ms] of Object.entries({touch: 80, adjust: 160, surface: 240, hinge: 280})) {
    expect(tokens).toContain("--" + key + ": " + ms + "ms");
    expect(tokens).toContain("--" + key + ": 0ms");
  }
  expect(css).not.toContain("scale(.97)");
  expect(css).toContain("flip var(--hinge) var(--arrive)");
});

it("places the semibold secondary group count directly after the faces", () => {
  const rule = css.split("all: unset;")[1].split("}")[0];
  expect(rule).not.toContain("margin-left");
  expect(rule).toContain("font-weight: 600");
  expect(rule).toContain("color: var(--group-secondary-text)");
  const tokens = readFileSync(new URL("../../app/styles/tokens.css", import.meta.url), "utf8");
  expect(tokens).toContain("--group-secondary-text: light-dark(#59616a, #b8bbc0)");
});
