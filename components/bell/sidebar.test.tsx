import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import styles from "./bell.module.css";
import { Bell, BellGlyph } from "./bell";
import { closeDialog } from "../ui/overlay";

vi.mock("../group/context", () => ({ useGroup: () => ({}) }));

it("labels the sidebar trigger as a collapsed dialog", () => {
  const html = renderToStaticMarkup(<Bell label />);
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html).toContain('aria-expanded="false"');
});

it("closes the modal before focusing the trigger without scrolling", () => {
  const close = vi.fn();
  const focus = vi.fn();
  closeDialog({ close }, { focus, isConnected: true });
  expect(close).toHaveBeenCalledBefore(focus);
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  closeDialog({ close }, { focus, isConnected: false });
  expect(focus).toHaveBeenCalledOnce();
});

it("keeps the mobile surface opaque and reserves the reversible grow effect for the sidebar", () => {
  const css = readFileSync(new URL("./bell.module.css", import.meta.url), "utf8");
  const base = readFileSync(new URL("../ui/overlay.module.css", import.meta.url), "utf8");
  expect(base).toContain('--from: translateX(100%)');
  expect(css).toContain("dialog::backdrop { background: transparent;");
  expect(css).toMatch(/\.anchor > dialog\s*\{[^}]*grid-template-rows: auto minmax\(0, 1fr\)/);
  expect(css).toMatch(/prefers-reduced-motion: no-preference\)\s*\{\s*\.anchor\[data-sidebar=true\] > dialog\[data-kind=panel\]\s*\{[^}]*--from: translateX\(-12px\) scale\(\.82, \.58\)/);
  expect(css).toContain("transform-origin: 0 calc(var(--top) - 22px)");
  expect(css).not.toMatch(/@keyframes slide|\[data-kind=full\][^{]*\{[^}]*opacity/);
  expect(css).toContain(".list[inert] { transform: translateX(-18px)");
  expect(css).toContain("transform: translateX(18px)");
});

it("does not replay a previous arrival when the bell mounts again", () => {
  for (const arrival of [0, 4, 4, 7]) {
    const html = renderToStaticMarkup(<BellGlyph arrival={arrival} />);
    expect(html).toContain("lucide-bell");
    expect(html).not.toContain(styles.ring);
  }
});

it("lets document disclosures consume Escape before the bell handles it inside the sheet", () => {
  const source = readFileSync(new URL("./bell.tsx", import.meta.url), "utf8");
  expect(source).not.toContain('window.addEventListener("keydown", back');
  expect(source).toContain('panel.addEventListener("keydown", back, true)');
  expect(source).toContain('panel.removeEventListener("keydown", back, true)');
});

it("aligns only the withdrawn notice with the list and clears the next divider", () => {
  const css = readFileSync(new URL("./bell.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.list > \.withdrawn\[role=alert\]\s*\{[^}]*text-align: left;[^}]*margin-bottom: 16px;/);
});
