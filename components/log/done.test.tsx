import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Done, editMoved } from "./done";
import { frames } from "./frame";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "g", me: { id: "me" }, members: [], types: [] }),
}));
let open = false;
vi.mock("@/components/share/whatsapp", () => ({
  WhatsApp: ({ children }: { children: (open: boolean) => ReactNode }) => children(open),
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
