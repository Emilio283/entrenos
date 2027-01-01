import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("keeps the phone pool at 230px and caps the desktop crop at 500px", () => {
  const css = readFileSync(new URL("./entry.css", import.meta.url), "utf8");
  const [phone, desktop] = css.split(/@media\s*\(min-width:\s*851px\)/);
  expect(phone).toMatch(/\.entry-art\s*\{[^}]*height:\s*230px/);
  expect(desktop).toMatch(/\.entry-art\s*\{[^}]*max-height:\s*500px/);
  expect(desktop).toMatch(/\.landing\s*\{[^}]*align-content:\s*center/);
});
