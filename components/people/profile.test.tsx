import { readFileSync } from "node:fs";
import s from "./profile.module.css";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { Profile } from "./profile";
import { ChangePhoto, undoPhotoRemoval } from "./change-photo";
import type { Post } from "@/lib/domain/posts";

const me = { id: "me", name: "Sam", photo: null, joined: true };
const friend = { ...me, id: "friend", name: "Kai" };
const types = Array.from({ length: 32 }, (_, i) => ({ id: "t" + i, own: true, name: "Sport " + i }));
vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "club", me, members: [me, friend], types }) }));

function posts(count: number): Post[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(i), createdAt: "", type: types[i % types.length].id, date: "2026-11-01",
    people: ["friend", "me"], photos: [], notes: [], mine: true,
  }));
}

it("returns focus to Change profile photo only after a successful undo", async () => {
  const focus = vi.fn();
  const portrait = { current: { focus } };
  const restore = vi.fn().mockRejectedValueOnce(new Error("conflict")).mockResolvedValueOnce(undefined);
  await expect(undoPhotoRemoval(restore, portrait)).rejects.toThrow("conflict");
  expect(focus).not.toHaveBeenCalled();
  await undoPhotoRemoval(restore, portrait);
  expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
});

it("reserves the rank and activity slots for an inactive member", () => {
  const html = render(<Profile member={me} posts={[]} year="2026" />);
  expect(html).toContain("Unranked");
  expect(html).toContain("No activity");
  expect(html).toContain("Change profile photo");
  expect(html).not.toMatch(/Kai|Sport|View all/);
});

it("counts only the selected year without offering photo changes or listing other people", () => {
  const html = render(<Profile member={friend} posts={posts(1)} year="2026" />);
  expect(html).toContain("Rank 1 of 2");
  expect(html).toContain(">workout<");
  expect(html).toContain("Sport 0");
  expect(html).not.toMatch(/Sam|Change profile photo|Sport 1|View all/);
  expect(render(<Profile member={friend} posts={posts(1)} year="2027" />)).toContain("Unranked");
});

it.each([0, 1, 2, 13, 60, 300])("keeps the total and Spanish label for %i workouts", count => {
  const member = { ...friend, name: "María Alejandra Fernández de los Ángeles" };
  const html = render(<LanguageProvider language="es" theme={null}>
    <Profile member={member} posts={posts(count)} year="2026" />
  </LanguageProvider>);
  expect(html).toContain('aria-label="' + count + '"');
  expect(html).toContain(count === 1 ? ">entreno<" : ">entrenos<");
  expect(html).toContain(member.name);
  expect(html).toContain("Por tipo");
});

it("ships the five desktop types and limits the phone preview before hydration", () => {
  const card = (count: number) => render(<Profile member={friend} posts={posts(count)} year="2026" />);
  expect(card(2)).not.toContain("View all");
  expect(card(3)).toContain(s.phoneOnly);
  expect(card(5)).toContain(s.phoneOnly);
  const html = card(60);
  expect(html).toContain("View all");
  expect(html).not.toContain(s.phoneOnly);
  expect(html.match(/title="Sport /g)).toHaveLength(5);
  const css = readFileSync(new URL("./profile.module.css", import.meta.url), "utf8");
  expect(css).toContain(".types > div:nth-child(n + 3) { display: none; }");
  expect(css).toContain(".head .phoneOnly { display: none; }");
});

it("places the full type list title in the panel header beside Close", () => {
  function OpenTypes() {
    const card = Profile({ member: me, posts: posts(6), year: "2026" });
    const sheet = card.props.children.at(-1);
    return <sheet.type {...sheet.props} open />;
  }
  const html = render(<OpenTypes />);
  expect(html).toMatch(/<h2[^>]*>By type<\/h2>.*aria-label="Close"/);
  expect(html.match(/By type<\/h2>/g)).toHaveLength(1);
});

it("anchors the photo sheet to the actual change button without relying on browser focus", () => {
  function Visit() {
    const control = ChangePhoto({});
    const view = control.type(control.props);
    const [row, sheet] = view.props.children;
    const portrait = row.props.children[0];
    expect(portrait.props.ref).toBeDefined();
    expect(sheet.props.anchor).toBe(portrait.props.ref);
    return null;
  }
  render(<Visit />);
});
