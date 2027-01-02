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
  vi.stubGlobal("window", { location: { href: "https://example.test/" }, matchMedia: (query: string) => ({ matches: query === "(width < 360px)" && width < 360 }) });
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
  vi.stubGlobal("window", { location: { href: "https://example.test/" }, matchMedia: () => ({ matches: false }) });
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

it.each([1024, 1440])("reserves only the month width across desktop selections at %ipx", width => {
  vi.stubGlobal("window", { location: { href: "https://example.test/" }, matchMedia: () => ({ matches: width < 360 }) });
  const months = ["2027-01", "2026-11", "2026-09"];
  for (const language of ["es", "en"] as const) {
    for (const month of months) {
      const html = render(<LanguageProvider language={language} theme={null}>
        <Album dashboard months={months} month={month} posts={[]} open={() => {}} />
      </LanguageProvider>);
      const reserved = Array.from(html.matchAll(/<span aria-hidden="true" class="[^"]*measure[^"]*">([^<]*)<\/span>/g),
        match => match[1]);
      expect(reserved).toContain(language === "es" ? "Noviembre de 2026" : "November 2026");
      expect(reserved).toContain(language === "es" ? "Setiembre de 2026" : "September 2026");
      expect(reserved).toHaveLength(months.length);
      expect(reserved).not.toContain(name);
      expect(html).toContain('value="tstrength" selected="">' + name + "</option>");
    }
  }
});

it("keeps desktop group sizes separate from phone controls and uses the same caption weight on both tile variants", () => {
  const css = readFileSync(new URL("./gallery.module.css", import.meta.url), "utf8");
  const desktop = css.split("@media (min-width: 900px) {")[1].split("\n}")[0];
  expect(desktop).toMatch(/\.album\[data-profile=false\] \.picker \{[^}]*font-size: 15px/);
  expect(desktop).toMatch(/\.picker:first-of-type \{[^}]*flex: none;[^}]*font-size: 17px/);
  expect(desktop).toContain(".picker:first-of-type span { grid-area: 1 / 1; }");
  expect(desktop).not.toMatch(/height: auto|white-space: normal|overflow-wrap: anywhere/);
  expect(css).toMatch(/\.bar \{[^}]*height: 48px/);
  expect(css).toMatch(/\.picker span \{[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis;[^}]*overflow: hidden/);
  expect(desktop).toContain(".measure { display: block; visibility: hidden; }");
  const tile = readFileSync(new URL("./tile.module.css", import.meta.url), "utf8");
  expect(tile).toMatch(/\.caption \{[^}]*font-weight: 600/);
});

it.each([["es", "Todavía no hay entrenos"], ["en", "No workouts yet"]] as const)(
  "shows the tilted sample only for a profile with no workouts in %s", (language, label) => {
    vi.stubGlobal("window", { location: { href: "https://example.test/" }, matchMedia: () => ({ matches: false }) });
    const view = (person: string, trained = false) => render(<LanguageProvider language={language} theme={null}>
      <Album profile={person} trained={trained} month="2026-10" open={() => {}} posts={[{
        id: "old", date: "2025-09-01", type: "gym", people: ["active"], createdAt: "",
        photos: [], notes: [], mine: true,
      }]} />
    </LanguageProvider>);
    expect(view("new")).toContain(label);
    expect(view("new")).toMatch(/<img[^>]*width="88" height="88"[^>]*src="\/tipos\/gym.jpg"/);
    expect(view("new", true)).not.toContain(label);
    expect(view("active")).not.toContain(label);
    expect(view("active")).not.toContain("/tipos/gym.jpg");
  },
);

it("only tightens the caption in four-column tiles up to 92px wide", () => {
  const tile = readFileSync(new URL("./tile.module.css", import.meta.url), "utf8");
  expect(tile).toMatch(/@container \(max-width: 92px\) \{\s*\[data-columns="4"\] \.caption \{ font-size: 12px; padding-inline: 4px; \}\s*\}/);
});
