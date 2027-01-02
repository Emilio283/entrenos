import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { GroupProvider } from "@/components/group/context";
import { Responses } from "./responses";
import { Comments, scrollToComment } from "./comments";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const me = { id: "a", name: "Ada", photo: null, joined: true };
const group = { id: "g", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };

test("comment markup is rendered as plain text", () => {
  const thread = { key: "test", data: undefined, failed: false, pending: false, write: async () => true };
  const note = { id: "n", by: me.id, text: "<em>hello</em>", at: "", replyTo: null };
  const html = renderToStaticMarkup(
    <GroupProvider group={group}>
      <Comments thread={thread} notes={[note]} open show={() => { }}>{null}</Comments>
    </GroupProvider>
  );
  expect(html).toContain("&lt;em&gt;hello&lt;/em&gt;");
});

test("the first frame reserves the full response slot and keeps private posts locked", () => {
  const render = (once: boolean) => renderToStaticMarkup(
    <GroupProvider group={group}>
      <Responses full target="" post={{
        id: "p", people: ["b"], mine: false, type: "gym", date: "", createdAt: "", notes: [],
        photos: [{ id: "f", by: "b", once, opened: false, seenBy: [] }],
      }} />
    </GroupProvider>
  );
  expect(render(false)).toMatch(/<div\b[^>]*aria-label=/);
  expect(render(true)).not.toMatch(/<div\b[^>]*aria-label=/);
  expect(render(false)).toContain("<input");
  expect(render(false)).toContain('data-full="true"');
  expect(render(true)).toContain('data-full="true"');
  expect(render(true)).not.toContain("<input");
});

test("feed reserves a row while the thread loads", () => {
  const post = { id: "p", people: ["a"], mine: true, type: "gym", date: "", createdAt: "", notes: [], photos: [] };
  const html = renderToStaticMarkup(<GroupProvider group={group}><Responses post={post} /></GroupProvider>);
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain("lucide-heart");
  expect(html).toContain("lucide-message-circle");
});

test("opens at the photo, seeks a linked comment once and follows an own send", () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({ id: String(i), scrollIntoView: vi.fn() }));
  const list = { children: rows, lastElementChild: rows.at(-1) } as unknown as HTMLElement;
  expect(scrollToComment(list, "")).toBeUndefined();
  expect(rows.some(row => row.scrollIntoView.mock.calls.length)).toBe(false);
  const waiting = scrollToComment({ children: [] as unknown as HTMLCollection, lastElementChild: null }, "20");
  const done = scrollToComment(list, waiting);
  scrollToComment(list, done);
  expect(rows[20].scrollIntoView).toHaveBeenCalledOnce();
  scrollToComment(list, "last");
  expect(rows[59].scrollIntoView).toHaveBeenCalledOnce();
});
