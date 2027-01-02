import { Children, isValidElement } from "react";
import { Sheet } from "@/components/ui/sheet";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { initialRead, newsSince } from "@/components/news/rules";
import { Done } from "@/components/log/done";
import type { Post } from "@/lib/domain/posts";
import { Dashboard, useUpload } from "./screen";

const me = { id: "me", name: "Ari", photo: null, joined: true };
const members = [me, { ...me, id: "other", name: "Bea" }];
const today = "2026-11-28";
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ me, members, history: members, id: "group", name: "Club", today, types: [] }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/news/use-news", () => ({
  useNews: (posts: Post[]) => ({ news: newsSince(posts, initialRead(posts, null)) }),
}));

const posts: Post[] = ["a", "tag", "b", "c", "d"].map(id => ({
  id, date: today, type: "gym", createdAt: today, mine: false, notes: [],
  people: id === "tag" ? ["other", "me"] : ["other"],
  photos: [{ id, by: "other", once: false, opened: false, seenBy: [] }],
}));

it("fills the desktop strip before the first-visit limit without changing phone tags", () => {
  const html = renderToStaticMarkup(<Dashboard posts={posts} />).split("/hoy?")[0];
  expect(html.match(/src="\/api\/photos\/[^"]+"/g)).toEqual(["a", "b", "c"].map(id => 'src="/api/photos/' + id + '"'));
  expect(newsSince(posts, null).map(post => post.id)).toEqual(["a", "tag", "b"]);
});

it("shows the shared Done screen with the saved workout and local photo until closed", () => {
  const saved = { ...posts[1], mine: true };
  const file = new Blob(["photo"]);
  const move = vi.fn();
  let step = 0;
  function Flow() {
    const { done, onSaved, editing, back } = useUpload(posts, move);
    if (step++ === 0) onSaved(saved, file);
    else if (step === 2) {
      expect(done?.type).toBe(Done);
      expect(done?.props.post).toBe(saved);
      expect(done?.props.file).toBe(file);
      done?.props.onEdit();
    } else if (step === 3) {
      expect(editing).toBe(saved);
      expect(done).toBeUndefined();
      back();
    } else if (step === 4) {
      expect(done?.props.file).toBe(file);
      done?.props.onClose();
    } else expect(done).toBeFalsy();
    return null;
  }
  renderToStaticMarkup(<Flow />);
  expect(step).toBe(5);
  expect(move).toHaveBeenCalledWith(saved.date);
});

it("keeps the closed desktop sheet mounted for the shared exit without retaining the receipt", () => {
  function Closed() {
    const page = Dashboard({ posts });
    const sheet = Children.toArray(page.props.children).find(child => isValidElement(child) && child.type === Sheet);
    expect(sheet).toMatchObject({ props: { kind: "bottom", open: false, children: null } });
    return null;
  }
  renderToStaticMarkup(<Closed />);
});
