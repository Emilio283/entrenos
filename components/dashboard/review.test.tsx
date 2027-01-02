import { readFileSync } from "node:fs";
import { useStories } from "@/components/news/viewer";
import type { PhotoViewerProps } from "@/components/viewer/photo-viewer";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { DayNavigation } from "@/components/day/date";
import { Day } from "@/components/day/screen";
import { Year } from "@/components/year/year";
import { Dashboard } from "./screen";
import { GroupShell, Sidebar, currentPlace } from "./sidebar";
import { CreateGroup } from "../groups/wizard";
import { Feed } from "./feed";
import type { Post } from "@/lib/domain/posts";

const members = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: "Participant".repeat(6) + i, joined: true, photo: null }));
const group = { id: "g", name: "Club", me: members[5], members, history: members, today: "2027-01-01", types: [] };
vi.mock("@/components/group/context", () => ({ useGroup: () => group }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}), useSearchParams: () => new URLSearchParams(), useSelectedLayoutSegments: () => [],
}));

it("links the selected day to Activity", () => {
  const html = renderToStaticMarkup(<DayNavigation date="2026-12-31" select={vi.fn()} compact />);
  expect(html).toContain('href="/g/g/hoy?date=2026-12-31"');
  expect(html).toContain("Activity");
  expect(html).not.toContain("Today");
});

it("ships the phone bell and wide people link once in the Activity shell", () => {
  const html = renderToStaticMarkup(<GroupShell><Day posts={[]} /></GroupShell>);
  expect(html.match(/lucide-bell/g)).toHaveLength(1);
  expect(html.match(/admin\?view=people/g)).toHaveLength(1);
  expect(html).toContain("6 members");
  expect(html).toContain('aria-label="Activity"');
});

it.each([["settings", "/ajustes"], ["profile", "/personas/5"]] as const)("marks only %s", (place, path) => {
  const html = renderToStaticMarkup(<Sidebar place={place} />);
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  const link = html.match(/<a [^>]*aria-current="page"[^>]*>/)?.[0];
  expect(link).toContain('href="/g/g' + path + '"');
});

it("renders the creation page once without mounting the sidebar before hydration", () => {
  const html = renderToStaticMarkup(<GroupShell><CreateGroup names={[]} email="a@example.test" left={30} home="/g/g" /></GroupShell>);
  expect(html).toMatch(/<form.*Group name/);
  expect(html).not.toContain("lucide-bell");
  expect(html.match(/<form/g)).toHaveLength(1);
  expect(html).not.toContain("<dialog");
});

it("selects the active destination across group routes", () => {
  expect(currentPlace([], "5")).toBe("home");
  expect(currentPlace(["hoy"], "5")).toBe("people");
  expect(currentPlace(["personas", "5"], "5")).toBe("profile");
  expect(currentPlace(["personas", "4"], "5")).toBe("other");
  expect(currentPlace(["ajustes"], "5")).toBe("settings");
  expect(currentPlace(["nuevo"], "5")).toBe("create");
});

it("has all groups and creation permission on the first render after switching", () => {
  const initial = { groups: [{ id: "a", name: "Swim", photo: null }, { ...group, photo: null }], creation: "open" as const };
  const html = renderToStaticMarkup(<Sidebar initial={initial} />);
  expect(html).toContain('href="/g/a"');
  expect(html).toContain('href="/g/g/nuevo"');
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
});

it("includes me in five rows and offers expansion when I rank sixth", () => {
  const html = renderToStaticMarkup(<Year posts={[]} compact />);
  expect(html.match(/<li\b/g)).toHaveLength(5);
  expect(html).toContain("/personas/5");
  expect(html).not.toContain("/personas/4");
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain("View all 6");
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

it("keeps both profile links in the participant header", () => {
  const post: Post = {
    id: "one", date: group.today, type: "gym", people: ["0","1"], photos: [], notes: [],
    createdAt: "2027-01-01T12:00:00Z", mine: false,
  };
  const html = renderToStaticMarkup(<Feed list={[post]} news={[]} day={group.today}
    move={vi.fn()} open={vi.fn()} edit={vi.fn()} />);
  for (const id of post.people) expect(html).toContain(`href="/g/g/personas/${id}"`);
});

const post: Post = {
  id: "post", date: group.today, type: "gym", people: ["0","1"], notes: [],
  createdAt: "2027-01-01T12:00:00Z", mine: false,
  photos: ["first", "second"].map((id, i) => ({ id, by: String(i), once: false, opened: false, seenBy: [] })),
};

it.each([false, true])("one-time tiles only repeat the author for group workouts, opened %s", opened => {
  const photos = [{ ...post.photos[0], once: true, opened }];
  const render = (people: string[]) => renderToStaticMarkup(<LanguageProvider language="es" theme={null}>
    <Feed list={[{ ...post, people, photos }]} news={[]} day={group.today} move={vi.fn()} open={vi.fn()} edit={vi.fn()} />
  </LanguageProvider>);
  const solo = render(["0"]);
  expect(solo).toContain(opened ? "Ya la viste" : "Ver una vez");
  expect(solo).not.toContain("<b>" + members[0].name);
  expect(render(["0", "1"])).toContain("<b>" + members[0].name + "</b>");
});

it.each([1, 2, 12])("keeps the year and gallery together beside %i posts", count => {
  const posts = Array.from({ length: count }, (_, i) => ({ ...post, id: String(i) }));
  const html = renderToStaticMarkup(<Dashboard posts={posts} />);
  expect(html.match(/<article\b/g) ?? []).toHaveLength(count);
  expect(html).toMatch(/<\/section><div[^>]*><section[^>]*>.*<ol.*<\/section><section[^>]*>.*\/galeria/);
});

it("invites an empty group to add its first workout", () => {
  const html = renderToStaticMarkup(<Dashboard posts={[]} people="people block" />);
  expect(html).toMatch(/brand-state.*<ol.*No photos yet.*people block/);
});

function feed(list: Post[], news: Post[]) {
  return renderToStaticMarkup(<Feed list={list} news={news} day={group.today}
    move={vi.fn()} open={vi.fn()} edit={vi.fn()} />);
}

it("shows each photo between the byline and responses", () => {
  const html = feed([post], []);
  expect(html.indexOf("/api/photos/first")).toBeGreaterThan(html.indexOf("/personas/1"));
  expect(html).toContain("/api/photos/second");
  expect(html.indexOf("lucide-message-circle")).toBeGreaterThan(html.indexOf("/api/photos/second"));
});

it("puts unread workouts above navigation even on an empty day", () => {
  const html = feed([], [post]);
  expect(html).toContain("/api/photos/first");
  expect(html.indexOf("/api/photos/first")).toBeLessThan(html.indexOf("/hoy?"));
});

it("puts the author’s note on their own photo", () => {
  const html = feed([{ ...post, notes: [{ by: "1", text: "Last lap" }] }], []);
  expect(html.indexOf("Last lap")).toBeGreaterThan(html.indexOf("/api/photos/second"));
  expect(html.match(/Last lap/g)).toHaveLength(1);
});

it("keeps one-time photos out of the strip and feed image requests", () => {
  const privatePost = { ...post, photos: [{ ...post.photos[0], once: true }] };
  expect(feed([privatePost], [privatePost])).not.toContain("/api/photos/first");
});

it("offers editing the latest photo without a group picker", () => {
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
      expect(props.onGroups).toBeUndefined();
    }
    return null;
  }
  renderToStaticMarkup(<Story />);
});

const css = readFileSync(new URL("./dashboard.module.css", import.meta.url), "utf8");

it("limits recent photos to three other workouts, excluding my participation", () => {
  const news = ["mine", "one", "two", "three", "four"].map(id => ({
    ...post, id, people: id === "mine" ? ["0", group.me.id] : ["0"],
    photos: [{ ...post.photos[0], id }],
  }));
  const html = feed([], news);
  expect(html.match(/<img\b/g)).toHaveLength(3);
  for (const id of ["one", "two", "three"]) expect(html).toContain("/api/photos/" + id);
  expect(html).not.toContain("/api/photos/mine");
  expect(html).not.toContain("/api/photos/four");
  expect(feed([], news.slice(0, 1))).not.toContain("<img");
});

it("reserves the desktop filter width and leaves the total intact beside a wrapping label", () => {
  const html = renderToStaticMarkup(<Year compact posts={Array.from({ length: 123 }, (_, i) =>
    ({ ...post, id: String(i), people: ["0"] }))} />);
  expect(html).toContain("<span>All</span> <b>123</b>");
  expect(css).toContain("--types: 140px");
  expect(css).not.toContain("--types: 116px");
  const style = readFileSync(new URL("../gallery/gallery.module.css", import.meta.url), "utf8");
  expect(style).toMatch(/\.year\[data-dashboard=true\] \.options button \{[^}]*gap: 8px;[^}]*overflow-wrap: normal/);
  expect(style).toMatch(/\.options span \{[^}]*overflow: hidden;[^}]*text-overflow: ellipsis/);
  expect(style).toMatch(/\.options b \{[^}]*flex: none;[^}]*white-space: nowrap;[^}]*text-align: right/);
});

it("keeps one bell in navigation and one people link in the header", () => {
  const html = renderToStaticMarkup(<><Sidebar /><Dashboard posts={[]} /></>);
  expect(html.match(/lucide-bell/g)).toHaveLength(1);
  expect(html).toMatch(/lucide-bell.*<\/nav>.*<header[^>]*>.*href="\/g\/g\/admin\?view=people".*6 members/);
  expect(html.match(/admin\?view=people/g)).toHaveLength(1);
  expect(html.match(/href="\/g\/g\/ajustes"/g)).toHaveLength(1);
});

it("shades recent photos across their full height and gives the name a shadow", () => {
  expect(css).toMatch(/button:has\(img\) time\s*\{[^}]*inset: 0[^}]*linear-gradient\(transparent, #0006 40%, #000e\)/);
  expect(css).toContain("text-shadow: 0 1px 3px #000");
});

it("omits the trailing period on Spanish recent dates", () => {
  const older = { ...post, date: "2026-11-26", createdAt: "2026-11-26T12:00:00Z" };
  const privatePost = { ...older, id: "private", photos: [{ ...older.photos[0], once: true }] };
  const html = renderToStaticMarkup(<LanguageProvider language="es" theme={null}>
    <Feed list={[]} news={[older, privatePost]} day={group.today} move={vi.fn()} open={vi.fn()} edit={vi.fn()} />
  </LanguageProvider>);
  expect(html).toContain("26 nov ·");
  expect(html).toContain("Ver una vez");
  expect(html.match(/<time>/g)).toHaveLength(1);
  expect(html.match(/href="\/g\/g\/personas\/0"/g)).toHaveLength(1);
  expect(html).not.toContain("26 nov.");
});

it("keeps the complete clock and 44px two-line byline when the desktop header overflows", () => {
  const style = readFileSync(new URL("../day/day.module.css", import.meta.url), "utf8");
  expect(style).toMatch(/\.post\[data-desktop=true\] \.row:has\(> \.details\) \{ min-height: 44px/);
  expect(style).toContain(".post[data-desktop=true] .details { display: block; }");
  expect(style).toContain(".details time { flex: none; white-space: pre; }");
  expect(style).toContain(".details small span { overflow: hidden; text-overflow: ellipsis; }");
});

it("fills the desktop upload sheet only on Done and removes its close bar", () => {
  expect(css).toMatch(/dialog\[data-kind="bottom"\]:has\(> div > \.receipt\)\s*\{[^}]*padding: 0;[^}]*max-height: 96dvh/);
  expect(css).toContain('dialog > div:has(+ div > .receipt) { display: none; }');
  expect(css).toMatch(/dialog\[data-kind="bottom"\]:last-child:not\(\[open\]\)\s*\{[^}]*height: min\(90dvh, 800px\)/);
  expect(css).toContain('.receipt > main { height: min(844px, 96dvh); }');
  expect(css).toContain('.receipt [data-size="34"] { --face: 30px; }');
});

it("keeps participants and workout type after the last one-time photo was viewed", () => {
  const viewed = { ...post, photos: [{ ...post.photos[0], once: true, opened: true }] };
  const html = feed([viewed], []);
  expect(html).toContain("Already viewed");
  expect(html).toContain("lucide-message-circle");
  expect(html).toContain("lucide-eye-closed");
  expect(html).toContain("Gym");
  for (const id of post.people) expect(html).toContain(`href="/g/g/personas/${id}"`);
});

it("shows the public caption and leaves a closed participant's photo and note out of Activity", () => {
  const mixed = {
    ...post,
    photos: [post.photos[0], { ...post.photos[1], once: true }],
    notes: [{ by: "0", text: "Public caption" }, { by: "1", text: "Hidden caption" }],
  };
  const html = feed([mixed], [mixed]);
  expect(html).toContain("Public caption");
  expect(html).not.toContain("Hidden caption");
  expect(html).not.toContain("/api/photos/second");
  expect(html).toContain("View once");
  expect(html).toContain('class="sr-only">New ');
  expect(html.match(/data-fresh="true"/g)).toHaveLength(3);
});
