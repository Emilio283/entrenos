import { ProfileQuery } from "../gallery/profile-link";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Profile } from "./profile";
import type { Post } from "@/lib/domain/posts";

const me = { id: "me", name: "Sam", photo: null, joined: true };
const friend = { ...me, id: "friend", name: "Kai" };
const members = [me];
vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "club", me, members }) }));

it("omits the switcher and place for an inactive solo member", () => {
  const html = render(<Profile member={me} posts={[]} year="2026" />);
  expect(html).not.toContain("<nav");
  expect(html).not.toContain("Rank");
  expect(html).toContain("Change profile photo");
});

it("uses the selected year for place and count without offering photo changes for a friend", () => {
  const post: Post = {
    id: "one", createdAt: "", type: "gym", date: "2026-11-01",
    people: ["friend"], photos: [], notes: [], mine: false,
  };
  members.push(friend);
  try {
    const html = render(<ProfileQuery value="month=2026-10&gallery=2026-11">
      <Profile member={friend} posts={[post]} year="2026" />
    </ProfileQuery>);
    expect(html).toContain("Rank 1 of 2");
    expect(html).toContain("/g/club/personas/me?month=2026-10&amp;gallery=2026-11");
    expect(html).not.toContain("Change profile photo");
    expect(render(<Profile member={friend} posts={[post]} year="2027" />)).not.toContain("Rank");
  } finally {
    members.pop();
  }
});
