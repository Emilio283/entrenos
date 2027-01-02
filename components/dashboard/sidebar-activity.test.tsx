import { act, Activity } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { BellGlyph } from "../bell/bell";
import { GroupShell } from "./sidebar";

vi.mock("next/link", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}), useSelectedLayoutSegments: () => [] }));
vi.mock("../group/phone-only", () => ({ useDesktop: () => true, isDesktop: () => true }));
vi.mock("../group/header", () => ({ useGroupMenu: () => ({}) }));
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "a", name: "Club", me: { id: "me", name: "Ana" } }),
}));

// ReactDOM runs the real Activity hide/reveal lifecycle. Supply only the DOM
// operations it needs in Node and record the positions committed before paint.
it("restores the last visible marker and history direction without replaying a bell", () => {
  const positions: string[] = [];
  const steps: string[] = [];
  const rings = vi.fn();
  let y = 100;
  const doc = Object.assign(new EventTarget(), {
    createElement: (name: string) => new ElementStub(name),
    createElementNS: (_ns: string, name: string) => new ElementStub(name),
  });
  class ElementStub extends EventTarget {
    nodeType = 1;
    ownerDocument = doc;
    tagName: string;
    dataset = {};
    scrollTop = 0;
    classList = { add: rings, remove: vi.fn() };
    style = {
      transition: "",
      setProperty: (name: string, value: string) => {
        if (name === "--position") positions.push(this.style.transition + ":" + value);
        if (name === "--step") steps.push(value);
      },
    };
    constructor(name: string) { super(); this.tagName = name.toUpperCase(); }
    get offsetHeight() {
      if (this.tagName === "I") positions.push("layout");
      return 44;
    }
    getBoundingClientRect() { return { top: 0 }; }
    querySelector() { return null; }
    querySelectorAll(selector: string) {
      return selector.includes("aria-current") ? [{
        offsetHeight: 44, closest: () => null, getBoundingClientRect: () => ({ top: y, bottom: y + 44 }),
      }] : [];
    }
    appendChild() {}
    removeChild() {}
    setAttribute() {}
    removeAttribute() {}
  }
  const entry = { index: 0 };
  const location = { pathname: "" };
  const browser = Object.assign(new EventTarget(), {
    document: doc, HTMLIFrameElement: class {}, innerWidth: 1440, innerHeight: 900,
    navigation: { currentEntry: entry },
  });
  const Observer = class { observe() {} disconnect() {} };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", browser);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("location", location);
  vi.stubGlobal("history", { state: null });
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("MutationObserver", Observer);
  const root = createRoot(new ElementStub("div") as unknown as HTMLElement);
  const paths = ["/g/a", "/g/b", "/g/a/ajustes", "/g/a/personas/me"];
  function visit(page: number, index: number, arrival: number) {
    location.pathname = paths[page];
    entry.index = index;
    y = 100 + page * 46;
    positions.length = 0;
    act(() => root.render(<>{paths.map((path, i) =>
      <Activity key={path} mode={page === i ? "visible" : "hidden"}>
        <GroupShell><BellGlyph arrival={arrival} /></GroupShell>
      </Activity>
    )}</>));
  }
  try {
    visit(0, 0, 0);
    expect(positions).toEqual([":100px"]);
    expect(steps).toEqual([]);
    visit(0, 0, 1);
    expect(rings).toHaveBeenCalledOnce();
    visit(1, 1, 1);
    expect(positions).toEqual(["none:100px", "layout", ":146px"]);
    visit(0, 2, 1);
    expect(positions).toEqual(["none:146px", "layout", ":100px"]);
    expect(rings).toHaveBeenCalledOnce();
    visit(2, 3, 1);
    visit(3, 4, 1);
    visit(2, 3, 1);
    expect(steps.slice(-2)).toEqual(["18px", "-18px"]);
    visit(3, 4, 1);
    expect(steps.at(-1)).toBe("18px");
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
