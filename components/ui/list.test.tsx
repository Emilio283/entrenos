import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { share } from "@/lib/text/share";
import { LanguageProvider } from "../language";
import styles from "./list.module.css";
import { List, matches, Search } from "./list";
import { Empty, Feedback, Gone, Loading, Retry } from "./feedback";

function people(count: number, expanded = false, countSelected = 2) {
  const names = Array.from({ length: count }, (_, i) => "Persona " + (i + 1));
  return render(<LanguageProvider language="es" theme={null}>
    <List names={names} expanded={expanded} selected={names.map((_, i) => i < countSelected)}>
      {names.map(name => <b key={name}>{name}</b>)}
    </List>
  </LanguageProvider>);
}

it.each([0, 1, 3, 4])("leaves %i people visible without search", count => {
  const html = people(count);
  expect(html.match(/<b>/g) ?? []).toHaveLength(count);
  expect(html).not.toMatch(/<input|<button/);
});

it.each([20, 30, 37, 60])("previews four of %i people and gives search its own row", count => {
  const preview = people(count);
  expect(preview.match(/<b>/g)).toHaveLength(4);
  expect(preview).toContain("Ver los " + count);
  expect(preview).toContain("2 elegidos");
  const all = people(count, true);
  expect(all.match(/<b>/g)).toHaveLength(count);
  expect(all).toContain('type="search"');
  expect(all).toContain(styles.scroll);
  expect(all).toContain("Ver selección · 2");
  expect(people(count, true, 0)).toMatch(/<button[^>]*disabled[^>]*>Ver selección · 0/);
});

it("preserves row identity and order for accents, duplicates and empty results", () => {
  const names = ["Ángel", "Ana", "Angel", "Paz"];
  expect(matches(names, "  ANGEL ")).toEqual([0, 2]);
  expect(matches(names, "angel", [false, true, true, false])).toEqual([2]);
  expect(matches(names, "", names.map(() => false))).toEqual([]);
  expect(matches(names, "Él")).toEqual([0, 2]);
  expect(matches(names, "Bea")).toEqual([]);
  expect(matches(names, "")).toEqual([0, 1, 2, 3]);
});

it("keeps undo in the filtered results without shifting the next person's identity", () => {
  expect(matches(["Ana", undefined, "Ángel", "Ana"], "angel")).toEqual([1, 2]);
});

it("search never submits the parent form and Escape clears the search first", () => {
  const search = vi.fn();
  function Form() {
    const input = Search({ id: "people", query: "Ana", search }).props.children;
    for (const key of ["Enter", "Escape"]) {
      const event = { key, preventDefault: vi.fn(), stopPropagation: vi.fn() };
      input.props.onKeyDown(event);
      expect(event.preventDefault).toHaveBeenCalledOnce();
      expect(event.stopPropagation).toHaveBeenCalledTimes(Number(key === "Escape"));
    }
    return null;
  }
  render(<Form />);
  expect(search).toHaveBeenCalledWith("");
});

it("keeps the participant footer in place when the selected rows change", () => {
  const list = readFileSync(new URL("./list.module.css", import.meta.url), "utf8");
  expect(list).toMatch(/\.list \{[^}]*overflow-anchor: none/);
  expect(list).toMatch(/\.scroll \{[^}]*flex: none;[^}]*height: clamp/);
});

it("keeps the composer controls on the same border box and reserves two lines of feedback", () => {
  const fields = readFileSync(new URL("./field.module.css", import.meta.url), "utf8");
  expect(fields).toMatch(/\.row > :is\(input, button\)[^{]*\{[^}]*box-sizing: border-box;[^}]*margin: 0;[^}]*height: 44px;[^}]*line-height: 22px/);
  const css = readFileSync(new URL("./controls.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.feedback\[data-reserve\][^{]*\{[^}]*min-height: 54px/);
  expect(render(<Feedback reserve id="name-error">{null}</Feedback>)).toContain('id="name-error"');
});

it("distinguishes loading, empty, failed and unavailable in both languages", () => {
  for (const language of ["es", "en"] as const) {
    const html = render(<LanguageProvider language={language} theme={null}>
      <Loading /><Empty>0</Empty><Retry retry={vi.fn()} /><Gone back={vi.fn()} />
    </LanguageProvider>);
    expect(html).toContain('role="alert"');
    expect(html).toContain('role="status"');
    expect(html).toContain(language === "es" ? "Reintentar" : "Try again");
    expect(html).toContain(language === "es" ? "Volver al grupo" : "Back to group");
  }
});

it("keeps retry under the error and leaves the primary action to the host when requested", () => {
  const quiet = render(<Retry quiet retry={vi.fn()}>Offline</Retry>);
  expect(quiet).toMatch(/role="alert"[^>]*>Offline<\/div><button[^>]*data-kind="quiet"[^>]*background:transparent[^>]*>Try again<\/button>/);
  expect(render(<Retry retry={vi.fn()} />)).toContain('data-kind="primary"');
});

it("brings phone search to the top for results without moving desktop search", () => {
  const scrollIntoView = vi.fn();
  function Form() {
    const input = Search({ id: "people", query: "", search: vi.fn() }).props.children;
    input.props.onFocus({ currentTarget: { scrollIntoView } });
    return null;
  }
  try {
    for (const matches of [false, true]) {
      vi.stubGlobal("window", { matchMedia: () => ({ matches }) });
      render(<Form />);
    }
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: "start" });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps expanded page results searchable without a scroll box", () => {
  const names = Array.from({ length: 30 }, (_, i) => "Group " + i);
  const html = render(<List page expanded names={names}>{names.map(name => <b key={name}>{name}</b>)}</List>);
  expect(html).toContain('type="search"');
  expect(html.match(/<b>/g)).toHaveLength(names.length);
  expect(html).not.toContain(styles.scroll);
});

it("uses one theme-aware ring outside the control for fields and keyboard focus", () => {
  const tokens = readFileSync(new URL("../../app/styles/tokens.css", import.meta.url), "utf8");
  const base = readFileSync(new URL("../../app/styles/base.css", import.meta.url), "utf8");
  expect(tokens).toContain("--focus-ring: 2px solid light-dark(#356bb0, #5f95d6)");
  expect(base).toMatch(/:focus-visible, :is\(input, textarea, select\):focus\s*\{\s*outline: var\(--focus-ring\);\s*outline-offset: 2px;/);
  for (const file of ["field", "controls", "close-dialog"]) {
    const css = readFileSync(new URL("./" + file + ".module.css", import.meta.url), "utf8");
    expect(css).not.toMatch(/outline(?:-offset)?:\s*-?\d/);
  }
});

it.each([
  ["es", "No pudimos cargar los grupos.", "Reintentar"],
  ["en", "We couldn’t load the groups.", "Try again"],
] as const)("names the groups that failed to load and keeps Retry quiet in %s", (language, message, retry) => {
  const html = render(<LanguageProvider language={language} theme={null}>
    <Retry quiet retry={vi.fn()} message={share[language].loadFailed} />
  </LanguageProvider>);
  expect(html).toContain(message);
  expect(html).toContain('data-kind="quiet"');
  expect(html).toContain(retry);
});
