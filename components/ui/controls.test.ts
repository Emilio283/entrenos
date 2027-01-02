import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./controls.module.css", import.meta.url), "utf8");

it("keeps group overflow text out of the avatar circles", () => {
  expect(css).toMatch(/\.faces.* b\s*\{[^}]*all: unset/);
});

it("uses the destructive label colour for the icon too", () => {
  expect(css).toContain('.item[data-danger="true"] { color: light-dark(#a13e35, #ef9389); }');
  expect(css).not.toMatch(/\.item svg\s*\{[^}]*color:/);
});

it("anchors the compact menu at every width with matching entry and exit", () => {
  const menu = css.slice(css.indexOf(".menu {"));
  expect(menu).not.toContain("@media");
  expect(menu).toContain("position: fixed");
  expect(menu).toContain("min(270px, 100vw - 16px)");
  expect(menu).toContain("transform var(--surface) var(--arrive)");
  expect(menu).toMatch(/\.menu\[inert\] \{[^}]*transition-timing-function: var\(--leave\)/);
  expect(menu.match(/scale\(\.62, \.28\)/g)).toHaveLength(2);
  expect(css).toMatch(/\.item \+ \.item::before \{[^}]*inset: 0 10px auto;[^}]*border-top: 1px solid var\(--divider\)/);
  expect(css).toMatch(/\n\.item \{[^}]*margin-inline: -10px;[^}]*padding: 8px 10px;/);
});

it("keeps tabular digits when controls reset their font", () => {
  expect(css).toMatch(/\.button, [^{]+\{[^}]*font: inherit;[^}]*font-variant-numeric: tabular-nums/);
});

it("aligns the icon glyph without moving the button target", () => {
  expect(css).not.toMatch(/\.icon > svg\s*\{[^}]*translate:/);
});

it("keeps phone navigation icons at 44px with the shared six-pixel radius", () => {
  expect(css).toMatch(/\.icon \{[^}]*width: 44px;[^}]*height: 44px/);
  expect(css).toMatch(/\.button, [^{]+\{[^}]*border-radius: 6px/);
  expect(css).not.toContain("lucide-arrow-left");
});

it("uses one press and release timing for controls without shrinking", () => {
  const tokens = readFileSync(new URL("../../app/styles/tokens.css", import.meta.url), "utf8");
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

it("keeps the busy label out of sizing and overrides disabled opacity while working", () => {
  const loading = readFileSync(new URL("./loading.module.css", import.meta.url), "utf8");
  expect(css).toContain(":is(.button, .icon)[data-press][aria-busy=true] { opacity: 1;");
  expect(css).toContain(".reserve { display: contents; visibility: hidden; }");
  expect(loading).toMatch(/\.action\[data-button=label\] \{[^}]*position: absolute;[^}]*inset: 0;/);
});

it("only washes the background of an idle disabled primary button", () => {
  expect(css).not.toMatch(/(?:\.icon|data-kind="row")[^{]*:disabled[^}]*background:/);
  expect(css).toMatch(/\.button\[data-kind=primary\]\[data-press\]:disabled:not\(\[aria-busy=true\]\) \{[^}]*background: var\(--wash\)/);
});
