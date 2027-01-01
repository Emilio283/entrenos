import { useStories } from "@/components/news/viewer";
import type { PhotoViewerProps } from "@/components/viewer/photo-viewer";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DayNavigation } from "@/components/day/date";
import { Year } from "@/components/year/year";
import { Feed } from "./feed";
import type { Post } from "@/lib/domain/posts";

const members = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: "Participant".repeat(6) + i, joined: true, photo: null }));
const group = { id: "g", me: members[5], members, history: members, today: "2027-01-01", types: [] };
vi.mock("@/components/group/context", () => ({ useGroup: () => group }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

it("links the selected day to Hoy", () => {
  const html = renderToStaticMarkup(<DayNavigation date="2026-12-31" select={vi.fn()} compact />);
  expect(html).toContain('href="/g/g/hoy?date=2026-12-31"');
});

it("does not offer expansion when my sixth row is already visible", () => {
  const html = renderToStaticMarkup(<Year posts={[]} compact />);
  expect(html.match(/<li\b/g)).toHaveLength(6);
  expect(html).not.toContain("aria-expanded");
});

it("shows former members last without linking to unavailable profiles", () => {
  const former = { ...members[0], id: "past", name: "Former", left: true };
  group.history = [former, ...members];
  try {
    const html = renderToStaticMarkup(<Year posts={[{
      id: "one", date: group.today, type: "gym", people: ["past"], photos: [], notes: [],
      createdAt: group.today, mine: false,
    }]} />);
    expect(html.indexOf("Former")).toBeGreaterThan(html.indexOf(members[5].name));
    expect(html).not.toContain("/personas/past");
  } finally {
    group.history = members;
  }
});

it("keeps both profile links and wraps long names instead of clipping them", () => {
  const post: Post = {
    id: "one", date: group.today, type: "gym", people: ["0","1"], photos: [], notes: [],
    createdAt: "2027-01-01T12:00:00Z", mine: false,
  };
  const html = renderToStaticMarkup(<Feed list={[post]} news={[]} day={group.today}
    move={vi.fn()} open={vi.fn()} edit={vi.fn()} />);
  for (const id of post.people) expect(html).toContain(`href="/g/g/personas/${id}"`);
  const css = readFileSync(new URL("./dashboard.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.people\s*\{[^}]*flex-wrap:\s*wrap/);
  expect(css).toMatch(/\.name\s*\{[^}]*overflow-wrap:\s*anywhere/);
  expect(css).not.toMatch(/\.name\s*\{[^}]*overflow:\s*hidden/);
});

it("offers edit and group management on the shared viewer with the latest photo", () => {
  const edit = vi.fn();
  const post: Post = {
    id: "mine", date: group.today, type: "gym", people: ["5"], photos: [], notes: [],
    createdAt: "2027-01-01T12:00:00Z", mine: true,
  };
  const updated = { ...post, photos: [{ id: "new", by: "5", once: false, opened: false, seenBy: [] }] };
  function Story() {
    const { open, viewer } = useStories([updated], edit);
    if (!viewer) open({ posts: [post], start: { post: post.id } });
    else {
      const props: PhotoViewerProps = viewer.props;
      expect(props.posts).toEqual([updated]);
      expect(props.onEdit).toBe(edit);
      expect(props.onGroups).toBe(edit);
    }
    return null;
  }
  renderToStaticMarkup(<Story />);
});
