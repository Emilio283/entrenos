import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("only paints a solid minus when the workout can be removed from that group", () => {
  const css = readFileSync(new URL("./also-share.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.action\s*\{[^}]*background: transparent/);
  expect(css).toMatch(/\.action\[aria-pressed=true\]:enabled\s*\{[^}]*background: var\(--primary-text\)/);
});
