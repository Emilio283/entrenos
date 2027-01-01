import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./viewer.module.css", import.meta.url), "utf8");

it("hides thumbnails only for focus inside responses, never the attachment checkbox", () => {
  expect(css).toMatch(/\.responses[^{}]*:focus[^{}]*\.strip\s*\{\s*display: none/);
  expect(css).not.toMatch(/\.footer:has\(:is\(input/);
});

it("uses the floating viewer from 851px", () => {
  expect(css).toMatch(/@media \(min-width: 851px\)\s*\{\s*\.viewer\s*\{[^}]*width: 420px/);
});
