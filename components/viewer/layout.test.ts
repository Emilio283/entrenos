import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./viewer.module.css", import.meta.url), "utf8");

it("hides thumbnails only for focus inside responses, never the attachment checkbox", () => {
  expect(css).toMatch(/\.responses[^{}]*:focus[^{}]*\.strip\s*\{\s*display: none/);
  expect(css).not.toMatch(/\.footer:has\(:is\(input/);
});

it("uses the floating viewer from 851px", () => {
  expect(css).toMatch(/@media \(min-width: 851px\)\s*\{\s*\.viewer\s*\{[^}]*width: min\(94vw, 480px\)/);
});

it("reserves the phone and desktop controls and shrinks only with comments open", () => {
  const desktop = css.split("@media (min-width: 851px) {")[1].split("@media")[0];
  expect(desktop).toContain("--responses: min(190px, 54dvh)");
  const shared = css.split("@media")[0];
  expect(shared).toContain("--responses: min(140px, 54dvh)");
  const rules = shared.split(".viewer:has(.responses [data-full=true] > div[aria-label])");
  expect(rules[1]).toMatch(/^ \.media\s*\{\s*flex: 0 0 140px;/);
  expect(rules[2]).toMatch(/^ \.footer\s*\{\s*flex: 1;/);
});

it("keeps collapsed and expanded photo captions above the phone strip until comments open", () => {
  const caption = readFileSync(new URL("../post/caption.module.css", import.meta.url), "utf8");
  const phone = css.split("@media (max-width: 850px) {")[1].split("@media")[0];
  expect(phone).toMatch(/\.viewer:has\(\.strip\) \.media\s*\{\s*--caption-bottom: 64px;/);
  expect(css).toMatch(/\.viewer:has\(\.responses [^{}]+\) \.media\s*\{[^}]*--caption-bottom: 18px;/);
  expect(caption).toMatch(/\.caption\[data-viewer\]:not\(\[data-large=true\]\)\s*\{\s*padding-bottom: var\(--caption-bottom, 18px\);/);
  expect(css).not.toContain(".caption");
});

it("stacks the thumbnail strip above the entire photo and caption on both layouts", () => {
  const shared = css.split("@media")[0];
  expect(shared).toMatch(/\.media\s*\{[^}]*isolation: isolate;/);
  expect(shared).toMatch(/\.strip\s*\{[^}]*z-index: 1;/);
});

it("covers only the thumbnails, never the preview in the add-photo panel inside the strip", () => {
  const tile = readFileSync(new URL("../news/thumbnail.module.css", import.meta.url), "utf8");
  expect(tile).toMatch(/\.tile\s*\{[^}]*position: absolute;/);
  expect(css).not.toMatch(/\.strip[^{},]* img/);
});

it("leaves room for the four-pixel focus outline and gap without shifting the viewer controls", () => {
  const responses = readFileSync(new URL("../responses/responses.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.responses \{[^}]*margin: 0 -4px -4px;/);
  expect(responses).toMatch(/\.root\[data-full=true\] \{[^}]*padding: 0 4px 4px;/);
  expect(responses).toContain(".root[data-full=true] .compose { gap: 8px; }");
});
