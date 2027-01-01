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
