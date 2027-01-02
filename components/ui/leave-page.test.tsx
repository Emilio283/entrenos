import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LeavePage } from "./leave";

vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useLayoutEffect: (setup: () => void) => setup(),
}));

it("consumes Escape before the group or workout back button can open a question", () => {
  const window = new EventTarget();
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", { querySelector: () => null });
  const escape = Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" });
  const click = vi.fn(() => escape.defaultPrevented);
  function Page() {
    const page = LeavePage({ children: null });
    page.props.children[0].props.ref.current = {
      querySelector: (selector: string) => selector === "[data-editor-back]" ? { click } : null,
    };
    return null;
  }
  try {
    renderToStaticMarkup(<Page />);
    window.dispatchEvent(escape);
    expect(click).toHaveReturnedWith(true);
  } finally { vi.unstubAllGlobals(); }
});

it("leaves Escape to an open dialog before going back", () => {
  const window = new EventTarget();
  vi.stubGlobal("window", window);
  let modal = true;
  vi.stubGlobal("document", { querySelector: () => modal ? {} : null });
  const back = vi.fn();
  function Page() {
    const page = LeavePage({ children: null });
    page.props.children[0].props.ref.current = {
      querySelector: (selector: string) => selector === "[data-editor-back]" ? { click: back } : null,
    };
    return null;
  }
  const escape = () => window.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" }));
  try {
    renderToStaticMarkup(<Page />);
    expect(escape()).toBe(true);
    expect(back).not.toHaveBeenCalled();
    modal = false;
    escape();
    expect(back).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});
