import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { pendingWork, remember, useLeaveGuard } from "./leave";

afterEach(() => vi.unstubAllGlobals());

function editor(sample?: string, busy = false) {
  return {
    querySelector: (key: string) => {
      if (key === '[data-hold="true"]') return busy ? {} : null;
      if (key === "[data-leave]" && sample !== undefined) return { dataset: { leave: sample } };
      return null;
    },
    querySelectorAll: () => [],
    contains: () => true,
  } as unknown as HTMLElement;
}

it("ignores recoverable drafts and holds the editor during saves", () => {
  expect(pendingWork(editor())).toBeUndefined();
  expect(pendingWork(editor("saving"))).toBe("saving");
  expect(pendingWork(editor("text", true))).toBeNull();
  expect(pendingWork(editor(undefined, true))).toBeNull();
});

it("restores focus, the selection direction and scroll without moving the page", () => {
  class Input {
    selectionStart = 2;
    selectionEnd = 7;
    selectionDirection = "backward";
    focus = vi.fn();
    setSelectionRange = vi.fn();
    scrollTop = 58;
    scrollLeft = 0;
  }
  vi.stubGlobal("HTMLInputElement", Input);
  const field = new Input();
  const root = Object.assign(editor(), { scrollTop: 32, querySelectorAll: () => [field] });
  const restore = remember(root, field as unknown as HTMLElement);
  root.scrollTop = field.scrollTop = 0;
  restore();
  expect(root.scrollTop).toBe(32);
  expect(field.scrollTop).toBe(58);
  expect(field.focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(field.setSelectionRange).toHaveBeenCalledWith(2, 7, "backward");
});

it("shows a single safe question and only explicit discard runs the original exit", () => {
  vi.stubGlobal("HTMLInputElement", class {});
  vi.stubGlobal("HTMLTextAreaElement", class {});
  const run = vi.fn();
  const root = { current: editor("text <img>") };
  let turn = 0;
  function Flow() {
    const guard = useLeaveGuard(root);
    if (turn++ === 0) guard.leave(run);
    return guard.prompt;
  }
  const html = renderToStaticMarkup(<LanguageProvider language="es" theme={null}><Flow /></LanguageProvider>);
  expect(html).toContain("¿Salir sin guardar?");
  expect(html).toContain("text &lt;img&gt;");
  expect(html).toContain("Seguir editando");
  expect(html).toContain("Descartar cambios");
  expect(html).not.toContain("<dialog");
  expect(run).not.toHaveBeenCalled();
});

it("a second Back stays and discard runs only the newly requested exit", () => {
  vi.stubGlobal("HTMLInputElement", class {});
  vi.stubGlobal("HTMLTextAreaElement", class {});
  const back = vi.fn();
  const exit = vi.fn();
  const root = { current: editor("draft") };
  let turn = 0;
  function Flow() {
    const guard = useLeaveGuard(root);
    switch (turn++) {
      case 0: guard.leave(back); break;
      case 1: guard.leave(back); break;
      case 2: guard.leave(exit); break;
      case 3: guard.prompt?.props.discard(); break;
    }
    return null;
  }
  renderToStaticMarkup(<Flow />);
  expect(back).not.toHaveBeenCalled();
  expect(exit).toHaveBeenCalledOnce();
});
