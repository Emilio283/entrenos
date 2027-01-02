import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { GroupProvider } from "@/components/group/context";
import { Slide } from "./slide";
import { PhotoViewer } from "./photo-viewer";
import { navigate } from "./story";
import styles from "./viewer.module.css";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

it("keeps the workout inside the drawer without a second dialog or close button", () => {
  const me = { id: "a", name: "Ari", photo: null, joined: true };
  const group = { id: "club", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };
  const post = { id: "1", people: ["a"], type: "gym", date: group.today, createdAt: "2026-01-01T12:00:00Z",
    mine: true, notes: [], photos: [] };
  const html = renderToStaticMarkup(<GroupProvider group={group}>
    <PhotoViewer inline posts={[post]} start={{ post: post.id }} onClose={vi.fn()} />
  </GroupProvider>);
  expect(html).toContain("Ari");
  expect(html).not.toContain("<dialog");
  expect(html).not.toContain('aria-label="Close"');
});

it("replaces the previous workout's names when advancing and returning", () => {
  const members = ["Ari", "Paz", "Leo"].map(name => ({ id: name, name, photo: null, joined: true }));
  const group = { id: "club", name: "Club", me: members[0], members, history: members, types: [], today: "2026-01-01" };
  const workouts = [["Ari"], ["Paz", "Leo"], ["Leo"], ["Paz"], ["Ari", "Leo"], ["Paz"]];
  const posts = workouts.map((people, i) => ({
    id: String(i), people, type: "gym", date: group.today, createdAt: "2026-01-01T12:00:00Z",
    mine: !i, notes: [], photos: [{ id: "p" + i, by: people[0], once: false, opened: false, seenBy: [] }],
  }));
  let cursor = { post: posts[0].id };
  for (const post of [...posts, ...posts.slice(0, -1).reverse()]) {
    cursor = navigate(cursor, cursor, { post: post.id })!;
    const html = renderToStaticMarkup(
      <GroupProvider group={group}>
        <PhotoViewer posts={posts} start={cursor} onClose={vi.fn()} />
      </GroupProvider>
    );
    expect(html.split(`class="${styles.names}"`)).toHaveLength(2);
    expect(Array.from(html.matchAll(/<a [^>]*>([^<]+)<\/a>/g), match => match[1])).toEqual(post.people);
  }
  const source = readFileSync(new URL("./photo-viewer.tsx", import.meta.url), "utf8");
  const keys = [...source.matchAll(/(?:styles\.names\}|<PostMenu) key=\{([^}]+)\}/g)].map(match => match[1]);
  expect(keys).toHaveLength(2);
  expect(new Set(keys).size).toBe(2);
});

it("keeps the once button and never requests the protected photo while opening", () => {
  const me = { id: "a", name: "Ari", photo: null, joined: true };
  const group = { id: "club", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };
  const photo = { id: "private", by: "b", once: true, opened: false, seenBy: [] };
  const post = { id: "p", people: ["b"], type: "gym", date: group.today, createdAt: "", mine: false, notes: [], photos: [photo] };
  const html = renderToStaticMarkup(<GroupProvider group={group}>
    <Slide post={post} photo={photo} slideId={photo.id} frame={vi.fn()} pending setPending={vi.fn()}
      consumed={false} mark={vi.fn()} onReveal={vi.fn()} close={vi.fn()} move={vi.fn()}>{null}</Slide>
  </GroupProvider>);
  expect(html).toContain("View once");
  expect(html).toContain('aria-busy="true"');
  expect(html.match(/Loading…/g)).toHaveLength(1);
  expect(html).not.toContain("/api/photos/");
});
