import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { Album } from "./album";

vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "g", history: [], members: [], today: "2026-11-01" }),
}));

it("uses lowercase Spanish month names and keeps English capitalization", () => {
  const album = (language: "es" | "en") => render(<LanguageProvider language={language} theme={null}>
    <Album posts={[]} open={() => {}} />
  </LanguageProvider>);
  expect(album("es")).toContain(">noviembre</option>");
  expect(album("en")).toContain(">November</option>");
});
