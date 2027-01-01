import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("keeps the page on the shared palette", () => {
  const css = readFileSync(new URL("./styles/base.css", import.meta.url), "utf8");
  expect(css).not.toContain("--danger:");
  expect(css).toContain("background: var(--paper)");
  expect(css).toContain("color: var(--primary-text)");
  expect(css).not.toMatch(/--[\w-]+:\s*(?:light-dark\(|#)/);
});
