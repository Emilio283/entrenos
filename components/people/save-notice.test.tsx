import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "../language";
import { NoticeRow, placeNotice, preferenceSaves, visibleNotice } from "./save-notice";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const viewer = { id: "a" };
const other = { id: "b" };
const destination = { viewer, members: [viewer, other], group: "g" };

it("does not show or restore another account's notice in the same tab", () => {
  const saves = preferenceSaves("a");
  saves.begin("Ada")(true);
  const [name] = saves.snapshot();
  saves.review(name, "g");
  expect(visibleNotice(saves.snapshot(), { ...destination, viewer: other })).toBeUndefined();
  expect(saves.take("b", "g")).toBeUndefined();
  const pending = saves.begin("New name");
  saves.clear();
  pending(true);
  expect(saves.snapshot()).toEqual([]);
  expect(saves.take("a", "g")).toBeUndefined();
  expect(preferenceSaves("a").snapshot()).toEqual([]);
});

it("keeps a phrase in its own group and off its editing page", () => {
  const saves = preferenceSaves("a");
  saves.begin("  Vamos\njuntos", "g")(true);
  const items = saves.snapshot();
  expect(visibleNotice(items, { ...destination, group: "h" })).toBeUndefined();
  expect(visibleNotice(items, { ...destination, page: "admin" })).toBeUndefined();
  expect(visibleNotice(items, destination)).toBe(items[0]);
  saves.review(items[0], "g");
  expect(saves.take("a", "h", "h")).toBeUndefined();
  expect(saves.take("a", "g", "g")?.value).toBe("  Vamos\njuntos");
  expect(saves.take("a", "g", "g")).toBeUndefined();
});

it.each([[other], [{ ...viewer, left: true }, other]])("hides a phrase after removal or departure (%j)", (...members) => {
  const saves = preferenceSaves("a");
  saves.begin("Private", "g")(true);
  expect(visibleNotice(saves.snapshot(), { ...destination, members })).toBeUndefined();
});

it("ignores replaced replies and clears only the successfully saved field", () => {
  const saves = preferenceSaves("a");
  const old = saves.begin("A");
  saves.begin("B")(true);
  old("uncertain");
  saves.begin("C", "g")(true);
  expect(saves.snapshot().map(n => n.value)).toEqual(["B", "C"]);
  const pin = saves.begin("Pinned elsewhere", "g", true);
  expect(saves.snapshot()).toHaveLength(2);
  pin();
  expect(visibleNotice(saves.snapshot(), { ...destination, page: "ajustes" })).toBeUndefined();
  expect(visibleNotice(saves.snapshot(), { ...destination, group: "h" })?.value).toBe("B");
  const finish = saves.begin("New name");
  expect(saves.snapshot()).toEqual([]);
  finish();
  expect(saves.snapshot()).toEqual([]);
});

it.each([
  ["es", undefined, true, "No se guardó tu nombre.", "/ajustes"],
  ["en", "g", true, "Your WhatsApp message wasn’t saved.", "/admin?view=people"],
  ["en", undefined, "uncertain", "We couldn’t confirm the save.", "/ajustes"],
  ["es", "g", "uncertain", "No pudimos confirmar el guardado.", "/admin?view=people"],
] as const)("announces one status in %s and reopens only the targeted draft", (language, group, failure, text, path) => {
  const saves = preferenceSaves("a");
  saves.begin("Private", group)(failure);
  const [notice] = saves.snapshot();
  let row!: ReturnType<typeof NoticeRow>;
  function Page() {
    return row = NoticeRow({ saves, notice, group: "g" });
  }
  const html = renderToStaticMarkup(<LanguageProvider language={language} theme={null}><Page /></LanguageProvider>);
  expect(html.match(/role="status"/g)).toHaveLength(1);
  expect(html).toContain(text);
  expect(html).not.toMatch(/role="alert"|Private|Retry|Reintentar/);
  row.props.children[1].props.onClick();
  expect(push).toHaveBeenLastCalledWith("/g/g" + path);
  expect(saves.take("a", "g", group)?.value).toBe("Private");
  row.props.children[2].props.onClick();
  expect(saves.snapshot()).toEqual([]);
});

it("puts one slot after the visible title or at the start of untitled content without focusing or scrolling", () => {
  const slot = { focus: vi.fn(), scrollIntoView: vi.fn() } as unknown as HTMLElement;
  const title = { nextSibling: null as HTMLElement | null, after: vi.fn((node: HTMLElement) => { title.nextSibling = node; }) };
  const hidden = { getClientRects: () => [], querySelector: vi.fn() };
  const main = { getClientRects: () => [{}], querySelector: vi.fn().mockReturnValue(title), prepend: vi.fn() };
  const root = { querySelectorAll: () => [hidden, main] } as unknown as HTMLElement;
  placeNotice(root, slot);
  placeNotice(root, slot);
  expect(title.after).toHaveBeenCalledExactlyOnceWith(slot);
  expect(hidden.querySelector).not.toHaveBeenCalled();
  main.querySelector.mockReturnValue(null);
  placeNotice(root, slot);
  expect(main.prepend).toHaveBeenCalledExactlyOnceWith(slot);
  expect(slot.focus).not.toHaveBeenCalled();
  expect(slot.scrollIntoView).not.toHaveBeenCalled();
});
