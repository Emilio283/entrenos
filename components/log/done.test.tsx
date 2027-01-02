import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Done, editMoved } from "./done";
import s from "./log.module.css";
import { frames } from "./frame";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "g", me: { id: "me" }, members: [], types: [] }),
}));
let open = false;
vi.mock("@/components/share/whatsapp", () => ({
  WhatsApp: ({ children }: { children: (open: boolean, trigger: ReactNode) => ReactNode }) =>
    children(open, !open && <button data-send="false"/>),
}));

it("keeps the measured receipt and removes private content from the page during sharing", () => {
  const post = {
    id: "w", people: ["me"], type: "gym", date: "2026-11-11", createdAt: "", mine: true,
    photos: [{ id: "p", by: "me", once: true, opened: false, seenBy: [] }],
    notes: [{ by: "me", text: "Private caption" }],
  };
  frames.set(post, { offset: 617, previous: 0 });
  const done = <Done post={post} posts={[]} file={new Blob()} onClose={vi.fn()} onEdit={vi.fn()}/>;
  const html = renderToStaticMarkup(done);
  const summary = html.split(`class="${s.summary}"`)[1];
  const [body, actions] = summary.split(`class="${s.actions}"`);
  expect(body).toContain(s.hero);
  expect(body).toContain(s.result);
  expect(actions.match(/<button /g)).toHaveLength(2);
  expect(actions).toContain('data-send="false"');
  expect(html).toContain("height:calc(100cqh - 617px)");
  expect(html).toContain('data-flip="true"');
  expect(html).toContain("Private caption");
  expect(html).toContain("background-size:cover");
  open = true;
  const hidden = renderToStaticMarkup(done);
  expect(hidden).not.toContain("Private caption");
  expect(hidden).not.toContain("background-size:cover");
});

it("clears the receipt before opening the destination editor", () => {
  const close = vi.fn();
  const router = { push: vi.fn(), replace: vi.fn() };
  editMoved("b", "w", false, close, router);
  expect(close).toHaveBeenCalledBefore(router.push);
  expect(router.push).toHaveBeenCalledWith("/g/b?edit=w");
});

it("scrolls the photo and details together between fixed rows only in short windows", () => {
  const css = readFileSync("components/log/log.module.css", "utf8");
  const short = css.match(/@media \(max-height: (\d+)px\) \{[^@]*?\n\}/);
  expect(Number(short?.[1])).toBeGreaterThanOrEqual(430);
  expect(Number(short?.[1])).toBeLessThan(568);
  expect(short?.[0]).toMatch(/\.summary \{[^}]*overflow: auto/);
  expect(short?.[0]).toMatch(/\.hero \{[^}]*min-height: 116px; max-height: 116px/);
  expect(short?.[0]).toMatch(/\.result \{[^}]*overflow: visible/);
  expect(short?.[0]).toMatch(/\.actions \{[^}]*gap: 12px; height: 48px/);
  expect(short?.[0]).toMatch(/\[data-send\] \{[^}]*position: static/);
});
