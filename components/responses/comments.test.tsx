import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { GroupProvider } from "@/components/group/context";
import { Responses } from "./responses";
import { Comments, Denied } from "./comments";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const me = { id: "a", name: "Ada", photo: null, joined: true };
const group = { id: "g", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };

test("comment markup is rendered as plain text", () => {
  const thread = { key: "test", data: undefined, failed: false, denied: undefined, pending: false, write: async () => true };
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

test("holds the page back only while a vanished workout is named", () => {
  const html = renderToStaticMarkup(<Denied text="Este entreno ya no existe." gone />);
  expect(html).toBe('<p role="alert" data-draft="true">Este entreno ya no existe.</p>');
  expect(renderToStaticMarkup(<Denied text="No se pudo guardar." gone={false} />)).not.toContain("data-draft");
});
