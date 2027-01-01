import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { GroupProvider } from "@/components/group/context";
import { PhotoViewer } from "./photo-viewer";
import { navigate } from "./story";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

it("replaces the previous workout's names when advancing and returning", () => {
  const members = ["Ari", "Paz", "Leo"].map(name => ({ id: name, name, photo: null, joined: true }));
  const group = { id: "club", name: "Club", me: members[0], members, history: members, types: [], today: "2026-01-01" };
  const posts = [["Ari"], ["Paz", "Leo"]].map((people, i) => ({
    id: String(i), people, type: "gym", date: group.today, createdAt: "2026-01-01T12:00:00Z",
    mine: !i, notes: [], photos: [{ id: "p" + i, by: people[0], once: false, opened: false, seenBy: [] }],
  }));
  let cursor = { post: posts[0].id };
  for (const post of [posts[0], posts[1], posts[0]]) {
    cursor = navigate(cursor, cursor, { post: post.id })!;
    const html = renderToStaticMarkup(
      <GroupProvider group={group}>
        <PhotoViewer posts={posts} start={cursor} onClose={vi.fn()} />
      </GroupProvider>
    );
    expect(Array.from(html.matchAll(/<a [^>]*>([^<]+)<\/a>/g), match => match[1])).toEqual(post.people);
  }
  const source = readFileSync(new URL("./photo-viewer.tsx", import.meta.url), "utf8");
  const keys = [...source.matchAll(/(?:styles\.names\}|<PostMenu) key=\{([^}]+)\}/g)].map(match => match[1]);
  expect(new Set(keys).size).toBe(keys.length);
});
