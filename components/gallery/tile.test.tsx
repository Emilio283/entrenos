import { LanguageProvider } from "@/components/language";
import { ProfileQuery } from "./profile-link";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Post } from "@/lib/domain/posts";
import GalleryLayout from "@/app/g/[group]/galeria/layout";
import GalleryLoading from "@/app/g/[group]/galeria/loading";
import GroupLoading from "@/app/g/[group]/loading";
import { GalleryRoute, loadingRow, openingProgress } from "./progress";
import { Grid } from "./grid";
import { Tile } from "./tile";

vi.mock("@/components/group/context", () => ({
  useGroup: () => ({
    id: "club", me: { id: "a" },
    history: [{ id: "a", name: "Kai" }, { id: "b", name: "Sam" }, { id: "c", name: "Lee", left: true, photo: "/api/people/photos/lee" }],
  }),
}));
vi.mock("@/components/group/types", () => ({ useTypes: () => ({ nameOf: () => "Gym", pictureOf: () => "/tipos/gym.jpg" }) }));

const photo = { id: "private", by: "b", once: true, opened: false, seenBy: [] };
const post: Post = {
  id: "shared", date: "2026-11-24", createdAt: "", people: ["a", "b"], type: "gym",
  notes: [], photos: [{ ...photo, by: "a", once: false, id: "public" }, photo], mine: true,
};

function tile(item: Post, person?: string, profile = false) {
  return render(<Tile desktop post={item} person={person} profile={profile} day="24" onOpen={() => {}} />);
}

it("uses the selected participant's cover without requesting view-once images", () => {
  expect(tile(post)).toContain("/api/photos/public");
  const locked = tile(post, "b");
  expect(locked).not.toContain("<img");
  expect(locked).toContain("View once");
  expect(locked).toContain("/g/club/personas/b");
  expect(tile({ ...post, photos: [{ ...photo, opened: true }] }, "b")).toContain("Viewed");
});

it("keeps the profile caption in the same action and shows the type picture without a photo", () => {
  const empty = tile({ ...post, photos: [] }, "a", true);
  expect(empty).toContain('src="/tipos/gym.jpg"');
  expect(empty).toContain('aria-label="Gym"');
  expect(empty).not.toContain("undefined");
  expect(empty).toContain(">Gym</span>");
  expect(empty).not.toContain("<time");
  expect(empty).not.toContain("href=");
});

it("shows former members without a broken profile link", () => {
  const former = tile({ ...post, people: ["c"], photos: [] });
  expect(former).toContain("Lee");
  expect(former).not.toContain("href=");
});

it("carries the gallery month and return filters into the profile", () => {
  const html = render(<ProfileQuery value="month=2026-11&gallery=2026-11&person=b">
    <Tile desktop post={post} person="b" day="24" onOpen={() => {}} />
  </ProfileQuery>);
  expect(html).toContain("/g/club/personas/b?month=2026-11&amp;gallery=2026-11&amp;person=b");
});

it("marks only the unread participant and keeps seen states outside the picture", () => {
  const fresh = { ...post, photos: [photo] };
  const cover = (person: string, item = post) => render(
    <Tile post={item} fresh={fresh} person={person} day="24" onOpen={() => {}} />
  );
  expect(cover("a")).toContain('data-fresh="false"');
  expect(cover("b")).toContain('data-fresh="true"');
  expect(cover("b")).not.toContain("/api/photos/private");
  const viewed = cover("b", { ...post, photos: [{ ...photo, opened: true }] });
  expect(viewed).toContain('data-fresh="false"');
  expect(viewed).toContain("lucide-eye-closed");
  expect(viewed).toMatch(/>Sam<\/span>.*>Viewed<\/span>/);
  expect(cover("a")).not.toContain("lucide-eye");
  const own = cover("a", { ...post, photos: [{ ...photo, by: "a", seenBy: ["b", "c"] }] });
  expect(own).toContain(">K</text>");
  expect(own).toContain(">Seen by 2</span>");
  expect(own).toMatch(/aria-label="[^"]*Seen by Sam and Lee"/);
});

it.each([
  ["es", "La vio Sam", "La vieron 2", "La vieron Sam y Lee"],
  ["en", "Seen by Sam", "Seen by 2", "Seen by Sam and Lee"],
] as const)("keeps the gallery status short and names all viewers in %s", (language, one, many, full) => {
  const renderOwn = (seenBy: string[]) => render(
    <LanguageProvider language={language} theme={null}>
      <Tile post={{ ...post, photos: [{ ...photo, by: "a", seenBy }] }} day="24" onOpen={() => {}} />
    </LanguageProvider>
  );
  expect(renderOwn(["b"])).toContain(`>${one}</span>`);
  const shared = renderOwn(["b", "c"]);
  expect(shared).toContain(`>${many}</span>`);
  expect(shared).toContain(`${full}"`);
});

it("marks a private portrait as pending even after it leaves the recent list", () => {
  const html = tile(post, "b");
  expect(html).toContain('data-pending="true"');
  expect(html).not.toContain("/api/photos/private");
  expect(tile({ ...post, photos: [{ ...photo, opened: true }] })).not.toContain('data-pending="true"');
});

it("does not mark my own unopened portrait as pending", () => {
  const html = tile({ ...post, photos: [{ ...photo, by: "a" }] });
  expect(html).not.toContain('data-pending="true"');
  expect(html).toContain("lucide-eye");
});

it("defers gallery images including portraits on closed tiles", () => {
  expect(tile(post)).toContain('loading="lazy"');
  const closed = tile({ ...post, people: ["c"], photos: [{ ...photo, by: "c" }] });
  expect(closed).toContain('loading="lazy"');
  expect(closed).toContain("/api/people/photos/lee");
  expect(closed).not.toContain("/api/photos/private");
});

it("shares one centered loading sign across the grid without opening private photos", () => {
  const posts = Array.from({ length: 11 }, (_, i) => ({ ...post, id: String(i) }));
  const grid = <Grid posts={posts} news={[]} openStory={vi.fn()} profile={false} month="2026-11" anchor={null} turn={vi.fn()}>{null}</Grid>;
  const html = render(grid);
  for (const stage of [<GalleryLoading key="waiting" />, grid]) {
    const page = render(<GalleryLayout>{stage}</GalleryLayout>);
    expect(page.match(/role="status"/g)).toHaveLength(1);
    expect(page).toContain("width:26px;height:26px");
  }
  for (const item of posts) {
    const cover = tile(item);
    expect(cover).toContain('data-loading="true"');
    expect(cover).not.toContain('role="status"');
    expect(cover).not.toContain("/api/photos/private");
  }
  expect(html.match(/role="status"/g)).toHaveLength(1);
  expect(html).toContain('data-overlay="true"');
  expect(html).not.toContain("/api/photos/private");
});
it("uses a count instead of names on profile tiles", () => {
  const html = tile({ ...post, photos: [{ ...photo, by: "a", seenBy: ["b"] }] }, "a", true);
  expect(html).toContain('aria-label="Gym, 24, Seen by 1"');
  expect(html).toContain(">Seen by 1</span>");
  expect(html).not.toContain(">Seen by Sam</span>");
  expect(html).not.toContain("/api/photos/private");
});

it("includes the name inside the only photo button on phones and keeps the desktop profile link", () => {
  const phone = render(<Tile post={post} person="b" day="24" onOpen={() => {}} />);
  expect(phone.match(/<button/g)).toHaveLength(1);
  expect(phone).toMatch(/<button[^>]*>.*>Sam<\/span>.*<\/button>/);
  expect(phone).not.toContain("href=");
  expect(phone).not.toContain("/api/photos/private");
  expect(tile(post, "b")).toMatch(/<\/button><a [^>]*href="\/g\/club\/personas\/b[^"]*">.*>Sam<\/span>/);
});

it("centers the sign in the nearest visible photo band with room between loaded tiles", () => {
  const middle = { left: 0, right: 98, top: 360, bottom: 430, pending: true };
  const above = { ...middle, top: 200, bottom: 270 };
  const below = { ...middle, top: 500, bottom: 570 };
  const loaded = { ...middle, left: 102, right: 200, pending: false };
  expect(loadingRow([above, middle, below], 100, 800)).toBe(395);
  expect(loadingRow([above, middle, loaded, below], 100, 800)).toBe(535);
  expect(loadingRow([middle, loaded], 100, 800)).toBeUndefined();
  expect(loadingRow([middle, { ...loaded, left: 130 }], 100, 800)).toBe(395);
  expect(loadingRow([below, { ...middle, bottom: 380 }], 100, 450)).toBeUndefined();
});

it("uses the same 26px overlay for the group fallback, gallery fallback and first grid", () => {
  const grid = <Grid posts={[post]} news={[]} openStory={vi.fn()} profile={false} month="2026-11" anchor={null} turn={vi.fn()}>{null}</Grid>;
  for (const stage of [<GroupLoading key="group" />, <GalleryLayout key="gallery"><GalleryLoading /></GalleryLayout>,
    <GalleryLayout key="grid">{grid}</GalleryLayout>]) {
    const html = render(<GalleryRoute active>{stage}</GalleryRoute>);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain('data-overlay="true"');
    expect(html).toContain("width:26px;height:26px");
    expect(html).not.toContain("width:28px");
  }
  const other = render(<GalleryRoute active={false}><GroupLoading /></GalleryRoute>);
  expect(other).toContain("width:28px;height:28px");
  expect(other).not.toContain("data-gallery-progress");
});

it("keeps the opening position until photos arrive and only picks rows on later pages", () => {
  const opening = openingProgress();
  const image = { complete: false };
  const first = { querySelector: () => image } as unknown as Element;
  const next = { querySelector: () => ({ complete: false }) } as unknown as Element;
  expect(opening([first, next])).toBe(true);
  image.complete = true;
  expect(opening([first, next])).toBe(false);
  expect(opening([next])).toBeUndefined();
  expect(opening([first, next])).toBeUndefined();
  expect(openingProgress()([])).toBe(false);
});

it.each([["es", "Ver una vez", "Ya la viste"], ["en", "View once", "Viewed"]] as const)(
  "keeps complete one-time captions on gallery tiles in %s", (language, once, seen) => {
    for (const opened of [false, true]) {
      const html = render(<LanguageProvider language={language} theme={null}>
        <Tile post={{ ...post, photos: [{ ...photo, opened }] }} person="b" profile day="24" onOpen={vi.fn()} />
      </LanguageProvider>);
      expect(html).toContain(">" + (opened ? seen : once) + "</span>");
      expect(html).not.toContain("Already viewed");
    }
  },
);
