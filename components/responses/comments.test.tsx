import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { GroupProvider } from "@/components/group/context";
import { Comments } from "./comments";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

test("comment markup is rendered as plain text", () => {
  const me = { id: "a", name: "Ada", photo: null, joined: true };
  const group = { id: "g", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };
  const thread = { key: "test", data: undefined, failed: false, pending: false, write: async () => true };
  const note = { id: "n", by: me.id, text: "<em>hello</em>", at: "", replyTo: null };
  const html = renderToStaticMarkup(
    <GroupProvider group={group}>
      <Comments thread={thread} notes={[note]} open show={() => { }}>{null}</Comments>
    </GroupProvider>
  );
  expect(html).toContain("&lt;em&gt;hello&lt;/em&gt;");
});
