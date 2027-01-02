import { renderToStaticMarkup as render } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { Post } from "@/lib/domain/posts";
import { Screen } from "./screen";
import { galleryKeysBlocked } from "./grid";

const me = { id: "me", name: "Sam", joined: true, photo: null };
const friend = { ...me, id: "friend", name: "Kai" };
const members = [me, friend];
const types = [{ id: "gym", name: "Gym", own: true }];
let url: URL;
let chooseYear: (year: string) => void;
vi.mock("next/navigation", () => ({ useRouter: () => ({}), useSearchParams: () => url.searchParams }));
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "g", today: "2027-01-31", types, me, members, history: members }),
}));
vi.mock("@/components/news/viewer", () => ({ useStories: () => ({ news: [] }) }));
vi.mock("@/components/year/selection", async original => {
  const { YearPicker } = await original<typeof import("@/components/year/selection")>();
  return { YearPicker: (props: Parameters<typeof YearPicker>[0]) => {
    chooseYear = props.select;
    return <YearPicker {...props} />;
  } };
});

afterEach(() => vi.unstubAllGlobals());

it("synchronizes the profile year and gallery month both ways without losing filters", () => {
  const posts: Post[] = ["2027-01-01", "2026-12-31", "2026-11-01"].map((date, index) => ({
    id: String(index), date, createdAt: "", type: "gym", people: index === 1 ? ["me"] : ["friend"],
    notes: [], photos: [], mine: false,
  }));
  url = new URL("https://example.test/g/g/personas/friend?month=2027-01&type=gym&at=0&gallery=2027-01");
  vi.stubGlobal("window", { location: url, history: {
    replaceState: (_state: unknown, _title: string, next: URL) => { url = next; },
  } });
  const page = () => render(<Screen member={friend} posts={posts} />);
  expect(page()).toContain('selected="">2027<');
  chooseYear("2026");
  expect(url.search).toBe("?month=2026-11&type=gym&gallery=2027-01");
  expect(page()).toMatch(/selected="">2026<.*value="2026-11" selected=""/);
  url.searchParams.set("month", "2027-01");
  expect(page()).toMatch(/selected="">2027<.*value="2027-01" selected=""/);
});

it("allows arrow keys after closing a workout menu that remains mounted", () => {
  let expanded = true;
  let dialog = false;
  vi.stubGlobal("document", { querySelector: (selector: string) =>
    selector.includes("[role=menu]") || (expanded && selector.includes("[aria-haspopup=menu][aria-expanded=true]")) ||
    (dialog && selector.includes("dialog[open]")) });
  expect(galleryKeysBlocked()).toBe(true);
  expanded = false;
  expect(galleryKeysBlocked()).toBe(false);
  dialog = true;
  expect(galleryKeysBlocked()).toBe(true);
});
