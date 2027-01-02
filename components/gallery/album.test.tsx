import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { Album } from "./album";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "g", history: [{ id: "a", name: "Sam" }], members: [], types: [{ id: "gym", own: true, name: "Gym" }], today: "2026-11-01" }),
}));

it("starts month names with a capital in Spanish and English", () => {
  const album = (language: "es" | "en") => render(<LanguageProvider language={language} theme={null}>
    <Album posts={[]} open={() => {}} />
  </LanguageProvider>);
  expect(album("es")).toContain(">Noviembre</option>");
  expect(album("en")).toContain(">November</option>");
});

it.each([{}, { dashboard: true }, { profile: "a" }])("reserves the same controls before measuring %o", props => {
  const html = render(<Album {...props} posts={[]} open={() => {}} />);
  expect(html).toMatch(/aria-label="Month".*value="tgym".*aria-label="Older".*aria-label="Newer"/);
  expect(html.includes('value="pa"')).toBe(!("profile" in props));
  expect(html.match(/disabled=""/g)).toHaveLength(2);
  expect(html).not.toContain("Load more");
});
