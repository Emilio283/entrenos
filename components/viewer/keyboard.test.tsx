import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { GroupProvider } from "@/components/group/context";
import { PhotoViewer } from "./photo-viewer";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
afterEach(() => vi.unstubAllGlobals());

const members = ["Ari", "Paz", "Leo"].map(name => ({ id: name, name, photo: null, joined: true }));
const group = { id: "club", name: "Club", members, history: members, me: members[0], today: "2027-01-01", types: [] };
const post = {
  id: "workout", people: members.map(m => m.id), mine: true, notes: [], date: group.today, type: "gym",
  createdAt: "2027-01-01T12:00:00Z",
  photos: members.map(({ id }) => ({ id, by: id, once: false, opened: false, seenBy: [] })),
};

function viewer(photo: string, inspect: (dialog: React.JSX.Element) => void) {
  function Inspect() {
    const dialog = PhotoViewer({ posts: [post], start: { post: post.id, photo }, onClose: vi.fn() })!;
    inspect(dialog);
    return null;
  }
  renderToStaticMarkup(<GroupProvider group={group}><Inspect /></GroupProvider>);
}

it("leaves arrow keys to the confirmation instead of changing slides", () => {
  class Target {
    matches() { return false; }
    closest(selector: string) { return selector.includes('[role="group"]') ? this : dialog; }
  }
  const dialog = new Target();
  vi.stubGlobal("HTMLElement", Target);
  viewer("Ari", node => {
    const preventDefault = vi.fn();
    node.props.onKeyDown({ key: "ArrowRight", currentTarget: dialog, target: new Target(), preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
  });
});

it("keeps the same strip mounted when a different public thumbnail is chosen", () => {
  const keys: string[] = [];
  for (const photo of ["Ari", "Paz"]) viewer(photo, node => {
    const slide = node.props.children.props.children.at(-1);
    keys.push(slide.props.children.key);
  });
  expect(keys[0]).toBe(keys[1]);
});

it("names view-once and already viewed thumbnails separately from ordinary photos", () => {
  const photos = post.photos.map((p, i) => ({ ...p, once: i > 0, opened: i === 2 }));
  const html = renderToStaticMarkup(<GroupProvider group={group}>
    <PhotoViewer posts={[{ ...post, photos }]} start={{ post: post.id }} onClose={vi.fn()} />
  </GroupProvider>);
  expect(html).toContain('aria-label="Photo by Ari"');
  expect(html).toContain('aria-label="Photo by Paz, View once"');
  expect(html).toContain('aria-label="Photo by Leo, View once, Already viewed"');
});
