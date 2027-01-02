import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { Album } from "./album";

const name = "Entrenamiento de fuerza y movilidad";
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useSyncExternalStore: (_: unknown, read: () => boolean) => read(),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("type=strength") }));
vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ id: "g", history: [], types: [{ id: "strength", own: true, name }], today: "2026-10-01" }),
}));

afterEach(() => vi.unstubAllGlobals());

it.each([320, 359, 360, 390])("preserves complete native picker values at %i px", width => {
  vi.stubGlobal("window", { matchMedia: (query: string) => ({ matches: query === "(width < 360px)" && width < 360 }) });
  for (const profile of [undefined, "a"]) {
    for (const language of ["es", "en"] as const) {
      const html = render(<LanguageProvider language={language} theme={null}>
        <Album profile={profile} posts={[]} open={() => {}} />
      </LanguageProvider>);
      const month = language === "es" ? "Octubre" : "October";
      const year = language === "es" ? " de 2026" : " 2026";
      expect(html).toContain('value="2026-10" selected="">' + month + (width < 360 ? year : "") + "</option>");
      expect(html).toContain('value="tstrength" selected="">' + name + "</option>");
    }
  }
});

it("reserves two 44px rows and a fixed month column only below 360px", () => {
  const css = readFileSync(new URL("./gallery.module.css", import.meta.url), "utf8");
  const narrow = css.split("@media (width < 360px) {")[1].split("\n}")[0];
  expect(narrow).toContain("grid-template-rows: repeat(2, 44px)");
  expect(narrow).toContain("grid-template-columns: 164px minmax(0, 1fr)");
  expect(narrow).toContain(".turns { grid-area: 1 / 2; }");
  expect(narrow).toContain(".picker { grid-row: 2; }");
});

it.each([
  ["es", "2026-09", "Setiembre de 2026", "Set 2026"],
  ["es", "2026-11", "Noviembre de 2026", "Nov 2026"],
  ["en", "2026-09", "September 2026", "Sep 2026"],
] as const)("keeps %s %s accessible while showing three letters and the year", (language, month, full, short) => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  for (const profile of [undefined, "a"]) {
    const html = render(<LanguageProvider language={language} theme={null}>
      <Album profile={profile} posts={[]} months={["2027-01", month]} month={month} open={() => {}} />
    </LanguageProvider>);
    expect(html).toContain('data-years="true"');
    expect(html).toContain(">" + short + "</span>");
    expect(html).toContain('value="' + month + '" selected="">' + full + "</option>");
  }
});

it("reserves the compact month width on one row from 360 through 430px only", () => {
  const css = readFileSync(new URL("./gallery.module.css", import.meta.url), "utf8");
  const compact = css.split("@media (360px <= width <= 430px) {")[1].split("\n}")[0];
  expect(compact).toContain(".picker:first-of-type { flex-shrink: 0; }");
  expect(compact).toContain(".picker[data-years=true] { flex-basis: 88px; }");
  expect(compact).toContain(".picker .shortMonth { display: block;");
});
