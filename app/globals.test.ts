import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("keeps the page on the shared palette", () => {
  const css = readFileSync(new URL("./styles/base.css", import.meta.url), "utf8");
  expect(css).not.toContain("--danger:");
  expect(css).toContain("background: var(--paper)");
  expect(css).toContain("color: var(--primary-text)");
  expect(css).not.toMatch(/--[\w-]+:\s*(?:light-dark\(|#)/);
});

it("splits the sign-in gap around errors and spaces the empty group separately", () => {
  const css = readFileSync(new URL("./styles/entry.css", import.meta.url), "utf8");
  expect(css).toContain('p:has(+ [role="alert"]) { margin-bottom: 20px; }');
  expect(css).toContain('.entry-intro [role="alert"] { margin-bottom: 12px; }');
  expect(css).toContain("section.brand-state { gap: 15px; }");
  expect(css).toContain("section.brand-state > strong { font-size: 16px; font-weight: 700; }");
});

it("uses quiet red discard text and keeps workout type weights stable", () => {
  const leave = readFileSync(new URL("../components/ui/leave.module.css", import.meta.url), "utf8");
  expect(leave).toMatch(/\.panel footer \.discard \{ background: transparent; color: var\(--error\)/);
  const log = readFileSync(new URL("../components/log/log.module.css", import.meta.url), "utf8");
  expect(log).toMatch(/\.types button \{[^}]*font-weight: 600;/);
  expect(log).not.toMatch(/\.types [^{]*\[aria-pressed=true\][^{]*\{[^}]*font-weight/);
});
