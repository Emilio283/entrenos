import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("keeps the legacy board on the shared palette", () => {
  const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");
  expect(css).not.toContain("--danger:");
  expect(css).toContain("--bg: var(--paper)");
  expect(css).toContain("--ink: var(--primary-text)");
  expect(css).toContain("--accent: var(--gold)");
  expect(css).not.toMatch(/--[\w-]+:\s*(?:light-dark\(|#)/);
});
