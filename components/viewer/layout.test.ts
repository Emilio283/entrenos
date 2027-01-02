import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./viewer.module.css", import.meta.url), "utf8");
const responses = readFileSync(new URL("../responses/responses.module.css", import.meta.url), "utf8");

it("hides thumbnails only for focus inside responses, never the attachment checkbox", () => {
  expect(css).toMatch(/\.responses[^{}]*:focus[^{}]*\.strip\s*\{\s*display: none/);
  expect(css).not.toMatch(/\.footer:has\(:is\(input/);
});

it("uses the floating viewer from 851px", () => {
  expect(css).toMatch(/@media \(min-width: 851px\)\s*\{\s*\.viewer\s*\{[^}]*width: min\(94vw, 480px\)/);
});

it("reserves the phone and desktop controls without resizing the photo for comments or the keyboard", () => {
  const desktop = css.split("@media (min-width: 851px) {")[1].split("@media")[0];
  expect(desktop).toContain("--responses: min(190px, 54dvh)");
  const shared = css.split("@media")[0];
  expect(shared).toContain("--responses: min(140px, 54dvh)");
  expect(css).toMatch(/\.column\s*\{[^}]*overflow-y: auto/);
  expect(css).toMatch(/\[data-keyboard\] \.column \.media \{ height: var\(--photo-height, 100%\)/);
  expect(css).not.toMatch(/:has\([^{}]+\) \.media\s*\{[^}]*(flex|height):/);
});

it("keeps collapsed and expanded photo captions above the phone strip until comments open", () => {
  const caption = readFileSync(new URL("../post/caption.module.css", import.meta.url), "utf8");
  const phone = css.split("@media (max-width: 850px) {")[1].split("@media")[0];
  expect(phone).toMatch(/\.viewer:has\(\.strip\) \.column\s*\{\s*--caption-bottom: 64px;/);
  expect(css).toMatch(/\.column:has\(\[data-thread\]\) [^{]+\{[^}]*position: static;/);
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

it("takes a failed send's height from the scroll area while keeping the photo and composer fixed", () => {
  expect(css).toContain("max-height: calc(min(70svh, 620px) - var(--send-error))");
  expect(css).toContain("max-height: calc(min(64dvh, 620px) - var(--send-error))");
  expect(css).toMatch(/\.media\s*\{[^}]*height: calc\(100% \+ var\(--send-error\)\)/);
  expect(css).toContain("height: calc(var(--responses) + var(--send-error))");
  expect(css).toContain("height: calc(48px + var(--send-error))");
});

it("leaves room for the four-pixel focus outline and gap without shifting the viewer controls", () => {
  expect(css).toMatch(/\.responses \{[^}]*margin: 0 -4px -4px;/);
  expect(responses).toMatch(/\.root\[data-full=true\] \{[^}]*padding: 0 4px 4px;/);
  expect(responses).toContain(".root[data-full=true] .compose { gap: 8px; }");
});

it("hides the summary and reactions only when the on-screen keyboard shrinks the footer", () => {
  expect(responses).toContain("[data-keyboard] .root[data-full=true]:has(input:focus) :is(.summary, .choices) { display: none; }");
  expect(responses).not.toMatch(/^\.root.*input:focus.*display: none/m);
  expect(css).toContain("[data-keyboard] .footer:has(.responses input:focus) { height: calc(48px + var(--send-error)); }");
});

it("centers the photo error on the plain stage without changing its size", () => {
  expect(css).toMatch(/\.stage\s*\{[^}]*place-items: center;[^}]*background: var\(--wash\)/);
  expect(css).toMatch(/\.photoFrame\s*\{[^}]*color: var\(--error\);[^}]*14px\/19px[^}]*text-align: center;/);
});

it("keeps the offline line in 44px and reserves it above the focused keyboard field", () => {
  expect(responses).toMatch(/\.root > \[data-read-error\] \{[^}]*height: 44px;[^}]*white-space: nowrap;/);
  expect(responses).toMatch(/\[data-read-error\] button \{[^}]*min-height: 44px;[^}]*background: transparent;/);
  expect(css).toContain(".viewer[data-keyboard]:has(.responses [data-read-error] ~ form input:focus) { --send-error: 44px; }");
});

const landscape = css.split("@media (min-width: 600px) and (height < 600px) and (orientation: landscape) {")[1];

it("fits the whole photo beside the scrolling thread in short landscape dialogs only", () => {
  expect(landscape).toContain("dialog.viewer[open]");
  expect(landscape).toContain("grid-template-columns: repeat(2, minmax(0, 1fr))");
  expect(landscape).toMatch(/\.column\s*\{[^}]*grid-area: 3 \/ 2;[^}]*position: static;/);
  expect(landscape).toMatch(/\.column \.media\s*\{[^}]*position: absolute;[^}]*inset: 65px calc\(50% \+ 8px\) var\(--bottom\) var\(--side\);[^}]*height: auto;/);
  expect(landscape).toContain("--bottom: max(5px, env(safe-area-inset-bottom))");
  expect(css).toMatch(/\.stage img\s*\{[^}]*object-fit: contain;/);
  expect(landscape).not.toContain("data-thread");
});

it("keeps the full landscape photo and opaque backdrop while fitting controls above the keyboard", () => {
  expect(landscape).toMatch(/\.footer\s*\{[^}]*grid-area: 4 \/ 2;/);
  expect(landscape).toMatch(/dialog\.viewer\[open\]\s*\{[^}]*height: 100dvh;/);
  expect(landscape).toMatch(/dialog\.viewer\[data-keyboard\]\s*\{[^}]*inset: 0;/);
  expect(landscape).toContain("padding-block: calc(var(--visible-top) + 4px) calc(var(--visible-bottom) + 4px)");
  expect(landscape).toContain("::backdrop { background: var(--paper); }");
  expect(landscape).not.toMatch(/\[data-keyboard\][^{]*\.media/);
  expect(landscape).toContain("grid-template-rows: 0 0 minmax(0, 1fr) auto");
  expect(landscape).toContain(".responses > [data-full] { overflow: visible; }");
  expect(landscape).not.toMatch(/overflow[^:]*: (scroll|auto)/);
});

it("shares the footer grid cell with the X and reserves its 44px target plus the send gap", () => {
  expect(landscape).toMatch(/\[data-pushed\]:has\([^)]*input:focus\) \.row \{[^}]*grid-area: 4 \/ 2;[^}]*position: static;[^}]*place-self: end start;/);
  expect(landscape).toMatch(/\[data-pushed\] \.responses form\[data-no-swipe\]:has\(> input:focus\) \{[^}]*padding-left: 52px;/);
  expect(landscape).not.toMatch(/\[data-pushed\][^{]*\.byline/);
});
