import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Sheet, SheetSlot, SheetStep, useSheetClosing } from "./sheet";
import { finishExit, Overlay } from "./overlay";

const state: unknown[] = [];
const effects: (() => void | (() => void))[] = [];
const back = vi.hoisted(() => vi.fn());
vi.mock("./track-back", () => ({ useOverlayBack: back }));
let index = 0;
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useCallback: (fn: unknown) => fn,
  useLayoutEffect: (run: () => void) => effects.push(run),
  useState: (initial: unknown) => {
    const i = index++;
    if (!(i in state)) state[i] = initial;
    return [state[i], (value: unknown) => { state[i] = value; }];
  },
}));

beforeEach(() => {
  effects.length = 0;
  state.length = 0;
  index = 0;
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "240ms" }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function sheet(title = "") {
  index = 0;
  const props = { open: !!title, title, kind: "bottom" as const, onClose: vi.fn(), children: title && "Private " + title };
  let result: ReturnType<typeof Sheet> = null;
  function Page() {
    result = Sheet(props);
    return null;
  }
  renderToStaticMarkup(<Page />);
  return result as ReturnType<typeof Sheet>;
}

function closing() {
  sheet("Receipt");
  const element = sheet()!;
  const transition = Promise.withResolvers<void>();
  const node = { getAnimations: () => [{ transitionProperty: "transform", finished: transition.promise }] };
  const cancel = finishExit(node as unknown as HTMLDialogElement, element.props.onExited);
  return { cancel, finish: transition.resolve, element };
}

it("keeps the inert header and receipt only until the exit finishes", async () => {
  const { element, finish } = closing();
  const html = renderToStaticMarkup(element);
  expect(html).toContain("inert");
  expect(html).toContain('aria-label="Receipt"');
  expect(html).toContain("</button>");
  expect(html).toContain("Private Receipt");
  finish();
  await Promise.resolve();
  expect(sheet()).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it("removes private content by the deadline even when the transition never resolves", () => {
  closing();
  vi.advanceTimersByTime(239);
  expect(sheet()).not.toBeNull();
  vi.advanceTimersByTime(1);
  expect(sheet()).toBeNull();
});

it("clears the receipt synchronously with reduced motion", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  closing();
  expect(sheet()).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it("reopens immediately and ignores the previous animation and timeout", async () => {
  const { cancel, finish } = closing();
  cancel?.();
  const html = renderToStaticMarkup(sheet("Edit"));
  expect(html).toContain("Private Edit");
  expect(html).not.toContain("Receipt");
  finish();
  await vi.advanceTimersByTimeAsync(240);
  expect(sheet()?.props.title).toBe("Edit");
});

function Form() {
  return <form data-closing={useSheetClosing()}>Draft</form>;
}

const capture = vi.fn();
function Editor({ error, close }: { error: string; close: () => void }) {
  const panel = Sheet({ open: true, kind: "bottom", title: "Edit", onClose: close,
    children: <><Form />{error}</> })!;
  capture(panel.props.onExited);
  return panel;
}

function slot(open: boolean, error = "") {
  index = 0;
  capture.mockClear();
  const close = vi.fn();
  const element = SheetSlot({ children: open && <Editor error={error} close={close} /> });
  const html = renderToStaticMarkup(element);
  return { key: element?.key, html, finish: capture.mock.lastCall?.[0], close };
}

it("keeps the editor on error and removes it only when the inner sheet finishes", () => {
  const open = slot(true);
  const updated = slot(true, "Retry");
  expect(updated.key).toBe(open.key);
  expect(updated.html).toContain("Retry");
  expect(updated.html).toContain('data-closing="false"');
  const leaving = slot(false);
  expect(leaving.key).toBe(open.key);
  expect(leaving.html).toContain('data-closing="true"');
  expect(leaving.html).toContain("inert");
  expect(leaving.html).toContain("Retry");
  leaving.finish();
  expect(slot(false).html).toBe("");
  expect(updated.close).not.toHaveBeenCalled();
});

it("starts a fresh form if the same editor is reopened during exit", () => {
  const first = slot(true, "Retry");
  slot(false);
  const next = slot(true);
  expect(next.key).not.toBe(first.key);
  expect(next.html).not.toContain("Retry");
  expect(next.html).toContain('data-closing="false"');
});

it("prevents clicks and form submission before they reach a leaving editor", () => {
  function Page() {
    const props = { kind: "bottom" as const, title: "Edit", children: <Form />, onClose: vi.fn() };
    const open = Overlay(props);
    const leaving = Overlay({ ...props, active: false });
    expect(leaving.props.inert).toBe(true);
    for (const name of ["onSubmitCapture", "onClickCapture"]) {
      expect(open.props[name]).toBeUndefined();
      const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
      leaving.props[name](event);
      expect(event.preventDefault).toHaveBeenCalledOnce();
      expect(event.stopPropagation).toHaveBeenCalledOnce();
    }
    return null;
  }
  renderToStaticMarkup(<Page />);
});

it.each(["Escape", "Back", "outside", "X"])("%s dismisses the sheet step and leaves its editor open", way => {
  const close = vi.fn();
  const cancel = vi.fn();
  const captureDialog = vi.fn<(node: ReturnType<typeof Overlay>) => void>();
  function Page() {
    const sheet = Sheet({ open: true, kind: "bottom", title: "Edit", onClose: close,
      children: <SheetStep title="Conflict" onClose={cancel}>Draft</SheetStep> })!;
    const dialog = Overlay(sheet.props);
    captureDialog(dialog);
    return dialog;
  }
  const html = renderToStaticMarkup(<Page />);
  expect(html.match(/<dialog/g)).toHaveLength(1);
  expect(html).toContain("Draft");
  const cleanup = effects.at(-1)!();
  const { props } = captureDialog.mock.lastCall![0];
  const node = { querySelector: () => null, getBoundingClientRect: () => ({ top: 100 }) };
  props.ref.current = node;
  const event = { target: node, currentTarget: node, clientY: 10, key: "Escape", nativeEvent: {},
    preventDefault: vi.fn(), stopPropagation: vi.fn() };
  if (way === "Back") back.mock.lastCall![0]();
  if (way === "Escape") props.onKeyDown(event);
  if (way === "outside") {
    props.onPointerDown(event);
    props.onClick(event);
  }
  if (way === "X") props.children[0].props.children.at(-1).props.onClick();
  expect(cancel).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
  cleanup?.();
  props.onKeyDown(event);
  expect(close).toHaveBeenCalledOnce();
});
