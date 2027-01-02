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
    const [phone, wide] = html.slice(html.indexOf("data-two-line")).split(`class="${styles.names}"`);
    const linked = (part: string) => Array.from(part.matchAll(/<a [^>]*>([^<]+)<\/a>/g), match => match[1]);
    expect(linked(phone)).toEqual(post.people);
    expect(linked(wide)).toEqual(post.people);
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

it.each(["", "note-1"])("opens comment target %j only on entry, not after swiping back", comment => {
  const me = { id: "a", name: "Ari", photo: null, joined: true };
  const group = { id: "club", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };
  const posts = ["first", "second"].map(id => ({
    id, people: ["a"], type: "gym", date: group.today, createdAt: "2026-01-01T12:00:00Z",
    mine: true, notes: [], photos: [],
  }));
  const visits: [string, string | undefined][] = [];
  function Swipe() {
    const viewer = PhotoViewer({ posts, start: { post: "first", comment }, onClose: vi.fn() })!;
    const slide = viewer.props.children.props.children.at(-1).props;
    const responses = slide.footer(slide.post).props.children.at(-1);
    visits.push([slide.post.id, responses.props.target]);
    if (visits.length === 1) slide.move(1);
    if (visits.length === 2) slide.move(-1);
    return null;
  }
  renderToStaticMarkup(<GroupProvider group={group}><Swipe /></GroupProvider>);
  expect(visits).toEqual([["first", comment], ["second", undefined], ["first", undefined]]);
});

it("blocks a second press on viewer controls only while the opening photo is present", () => {
  const me = { id: "a", name: "Ari", photo: null, joined: true };
  const group = { id: "club", name: "Club", me, members: [me], history: [me], types: [], today: "2026-01-01" };
  const post = { id: "1", people: ["a"], type: "gym", date: group.today, createdAt: "2026-01-01T12:00:00Z",
    mine: true, notes: [], photos: [] };
  class Control {
    constructor(readonly tag: string, readonly close = false) {}
    closest(selector: string) {
      return selector.includes(this.tag) && !(this.close && selector.includes(":not([data-viewer-close])")) ? this : null;
    }
  }
  function Press() {
    const viewer = PhotoViewer({ posts: [post], start: { post: post.id }, onClose: vi.fn() })!;
    const link = new Control("a");
    const button = new Control("button");
    const close = new Control("button", true);
    let opening = false;
    const currentTarget = { querySelector: (selector: string) => opening && selector === `.${styles.flight}` ? {} : null };
    function press(target: Control, blocked: boolean) {
      const event = { currentTarget, target, preventDefault: vi.fn(), stopPropagation: vi.fn() };
      viewer.props.onClickCapture(event);
      expect(event.preventDefault).toHaveBeenCalledTimes(Number(blocked));
      expect(event.stopPropagation).toHaveBeenCalledTimes(Number(blocked));
    }
    press(link, false);
    opening = true;
    press(link, true);
    press(button, true);
    press(close, false);
    opening = false;
    press(link, false);
    press(button, false);
    return null;
  }
  vi.stubGlobal("Element", Control);
  try {
    renderToStaticMarkup(<GroupProvider group={group}><Press /></GroupProvider>);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("links the displayed photo's author in a shortened byline unless they left", () => {
  const members = ["Ari", "Paz", "Leo"].map(id => ({ id, name: id, photo: null, joined: true }));
  const history = [...members, { ...members[0], id: "Sol", name: "Sol", left: true as const }];
  const group = { id: "club", name: "Club", me: members[0], members, history, types: [], today: "2026-01-01" };
  const people = history.map(person => person.id);
  const post = {
    id: "shared", people, type: "gym", date: group.today, createdAt: "2026-01-01T12:00:00Z", mine: true, notes: [],
    photos: people.map(by => ({ id: by, by, once: false, opened: false, seenBy: [] })),
  };
  const render = (photo: string) => renderToStaticMarkup(<GroupProvider group={group}>
    <PhotoViewer posts={[post]} start={{ post: post.id, photo }} onClose={vi.fn()} />
  </GroupProvider>);
  for (const author of members) {
    expect(render(author.id)).toContain(`href="/g/club/personas/${author.id}">${author.name}</a>`);
  }
  expect(render("Sol")).toContain("<span>Sol</span>");
  expect(render("Sol")).not.toContain("/personas/Sol");
});
