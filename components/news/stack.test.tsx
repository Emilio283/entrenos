import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { NewsStack } from "./stack";

const photo = { by: "b", once: true, opened: false, seenBy: [], id: "secret" };
const post = { id: "p", people: ["b"], type: "gym", photos: [photo], notes: [], mine: false, date: "", createdAt: "" };
const own = { ...post, mine: true, people: ["a"], photos: [{ ...photo, by: "a", once: false }] };

vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ me: { id: "a" }, history: [{ id: "b", name: "Sam Sol" }, { id: "a", name: "Kai" }] }),
}));
vi.mock("@/components/group/types", () => ({ useTypes: () => ({ pictureOf: () => "/tipos/gym.jpg" }) }));
vi.mock("./viewer", () => ({ useStories: () => ({ news }) }));
let news: typeof post[] = [];

it.each([0, 1, 2, 9, 10])("renders the stack for %i new photos", count => {
  news = Array.from({ length: count }, (_, i) => ({ ...post, id: String(i) }));
  for (const language of ["es", "en"] as const) {
    const html = render(<LanguageProvider language={language} theme={null}><NewsStack posts={[own]} /></LanguageProvider>);
    if (!count) {
      expect(html).toBe("");
      continue;
    }
    expect(html).toContain('data-fresh="true"');
    expect(html.match(/<sup[^>]*>([^<]*)/u)?.[1]).toBe(count < 2 ? undefined : count > 9 ? "9+" : String(count));
    expect(html).toContain(`aria-label="${count} `);
    expect(html).toContain("Sam Sol");
    expect(html).toContain(language === "es" ? "Ver una vez" : "View once");
    expect(html).toContain(">SS</text>");
    expect(html).not.toContain("secret");
    expect(html).not.toContain("<img");
  }
});

it("counts available photos within a shared workout", () => {
  news = [{ ...post, photos: [photo, { ...photo, id: "second" }, { ...photo, id: "spent", opened: true }] }];
  const html = render(<NewsStack posts={[own]} />);
  expect(html).toContain('aria-label="2 new, Photo by Sam Sol, View once"');
  expect(html).toContain(">2</sup>");
});

it("leaves the corner empty when there are no new pictures", () => {
  news = [{ ...post, photos: [] }];
  expect(render(<NewsStack posts={[]} />)).toBe("");
});
