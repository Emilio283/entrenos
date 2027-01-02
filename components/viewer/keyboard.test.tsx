import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { GroupProvider } from "@/components/group/context";
import { keyboardTarget } from "@/components/responses/comments";
import { keyboardOffset, watchColumn } from "./slide";
import { PhotoViewer, watchClose } from "./photo-viewer";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
afterEach(() => vi.unstubAllGlobals());

const members = ["Ari", "Paz", "Leo"].map(name => ({ id: name, name, photo: null, joined: true }));
const group = { id: "club", name: "Club", members, history: members, me: members[0], today: "2027-01-01", types: [] };
const post = {
  id: "workout", people: members.map(m => m.id), mine: true, notes: [], date: group.today, type: "gym",
  createdAt: "2027-01-01T12:00:00Z",
  photos: members.map(({ id }) => ({ id, by: id, once: false, opened: false, seenBy: [] })),
};

function viewer(photo: string, inspect: (dialog: React.JSX.Element) => void, onClose = vi.fn()) {
  function Inspect() {
    const dialog = PhotoViewer({ posts: [post], start: { post: post.id, photo }, onClose })!;
    inspect(dialog);
    return null;
  }
  renderToStaticMarkup(<GroupProvider group={group}><Inspect /></GroupProvider>);
}

it("leaves arrow keys to the confirmation instead of changing slides", () => {
  class Target {
    matches() { return false; }
    closest(selector: string) { return selector.includes('[role="group"]') ? this : dialog; }
  }
  const dialog = new Target();
  vi.stubGlobal("HTMLElement", Target);
  viewer("Ari", node => {
    const preventDefault = vi.fn();
    node.props.onKeyDown({ key: "ArrowRight", currentTarget: dialog, target: new Target(), preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
  });
});

it("keeps the same strip mounted when a different public thumbnail is chosen", () => {
  const keys: string[] = [];
  for (const photo of ["Ari", "Paz"]) viewer(photo, node => {
    const slide = node.props.children.props.children.at(-1);
    keys.push(slide.props.children.key);
  });
  expect(keys[0]).toBe(keys[1]);
});

it("names view-once and already viewed thumbnails separately from ordinary photos", () => {
  const photos = post.photos.map((p, i) => ({ ...p, once: i > 0, opened: i === 2 }));
  const html = renderToStaticMarkup(<GroupProvider group={group}>
    <PhotoViewer posts={[{ ...post, photos }]} start={{ post: post.id }} onClose={vi.fn()} />
  </GroupProvider>);
  expect(html).toContain('aria-label="Photo by Ari"');
  expect(html).toContain('aria-label="Photo by Paz, View once"');
  expect(html).toContain('aria-label="Photo by Leo, View once, Already viewed"');
});

it.each([0, 1, 20, 60, 120])("keeps the reader's place among %i comments", count => {
  const rows = Array.from({ length: count || 1 }, (_, i) => ({
    id: String(i), getBoundingClientRect: () => ({ top: 10 + i * 50, bottom: 60 + i * 50 }),
  } as unknown as Element));
  const view = { top: 100, bottom: 325 };
  expect(keyboardTarget(view, rows)).toBe(count > 1 ? rows[5] : rows[0]);
  expect(keyboardTarget(view, rows, "3")).toBe(rows[3] ?? rows[0]);
  expect(keyboardTarget({ top: 0, bottom: 5 }, rows)).toBe(rows.at(-1));
  expect(keyboardTarget({ top: 0, bottom: 10000 }, rows)).toBe(rows.at(-1));
});

it("uses the nearest edge with 12px clearance and aligns a tall comment at the top", () => {
  const view = { top: 100, bottom: 300 };
  expect(keyboardOffset(view, { top: 112, bottom: 288 })).toBe(0);
  expect(keyboardOffset(view, { top: 105, bottom: 159 })).toBe(-7);
  expect(keyboardOffset(view, { top: 263, bottom: 320 })).toBe(32);
  expect(keyboardOffset(view, { top: 122, bottom: 350 })).toBe(10);
});

it.each(["normal", "manual", "rotate", "sideways"])("tracks keyboard and error height until the reader takes over (%s)", mode => {
  const manual = mode === "manual";
  let resize!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  let sideways = mode === "sideways";
  vi.stubGlobal("getComputedStyle", () => ({ position: sideways ? "absolute" : "relative" }));
  let keyboard = false;
  let bottom = 600;
  const style = { setProperty: vi.fn(), removeProperty: vi.fn() };
  const column = Object.assign(new EventTarget(), {
    style, clientHeight: 500, scrollTop: 80, contains: () => true,
    closest: () => keyboard ? {} : null,
    getBoundingClientRect: () => ({ top: 100, bottom }),
    scrollTo(_: number, y: number) { this.scrollTop = y; },
  });
  const row = {
    getClientRects: () => [{}],
    getBoundingClientRect: () => ({ top: 580 - column.scrollTop, bottom: 640 - column.scrollTop }),
  };
  const media = { offsetHeight: 500 };
  const cleanup = watchColumn(column as unknown as HTMLElement, media as HTMLElement);
  resize();
  const last = {
    id: "last",
    getClientRects: () => [{}],
    getBoundingClientRect: () => ({ top: 840 - column.scrollTop, bottom: 900 - column.scrollTop }),
  };
  const rows = [row, last] as unknown as Element[];
  const detail = keyboardTarget(column.getBoundingClientRect(), rows);
  column.dispatchEvent(new CustomEvent("commentfocus", { detail }));
  expect(column.scrollTop).toBe(80);
  keyboard = true;
  media.offsetHeight = 200;
  bottom = 400;
  resize();
  expect(column.scrollTop).toBe(252);
  if (sideways) expect(style.removeProperty).toHaveBeenCalledWith("--photo-height");
  else expect(style.setProperty).toHaveBeenCalledExactlyOnceWith("--photo-height", "500px");
  if (manual) column.dispatchEvent(new Event("pointerdown"));
  bottom -= 32;
  resize();
  expect(column.scrollTop).toBe(manual ? 252 : 284);
  bottom += 32;
  resize();
  expect(column.scrollTop).toBe(manual ? 252 : 284);
  bottom -= 38;
  resize();
  expect(column.scrollTop).toBe(manual ? 252 : 290);
  if (mode === "rotate") {
    sideways = true;
    resize();
    expect(column.scrollTop).toBe(290);
    sideways = false;
    resize();
    expect(column.scrollTop).toBe(290);
  }
  keyboard = false;
  resize();
  expect(column.scrollTop).toBe(manual ? 252 : 80);
  for (const reply of [undefined, "last"]) {
    bottom = 600;
    const reopened = keyboardTarget(column.getBoundingClientRect(), rows, reply);
    column.dispatchEvent(new CustomEvent("commentfocus", { detail: reopened }));
    keyboard = true;
    bottom = 400;
    resize();
    const target = reply ? last : row;
    expect(target.getBoundingClientRect().bottom).toBe(bottom - 12);
    keyboard = false;
    resize();
  }
  cleanup();
});

it.each([[true, 1], [false, 0]])("closes on its own cancel only, not on a file window's: own %s", (own, times) => {
  const onClose = vi.fn();
  const currentTarget = {};
  viewer(members[0].id, dialog => dialog.props.onCancel({
    target: own ? currentTarget : {}, currentTarget, preventDefault: vi.fn(),
  }), onClose);
  expect(onClose).toHaveBeenCalledTimes(times);
});

it("moves the one close target only while the keyboard cuts into the landscape header", () => {
  const viewport = new EventTarget() as VisualViewport;
  let top = "0px";
  let header = "21px";
  let pushed = false;
  const node = {
    style: { getPropertyValue: () => top },
    toggleAttribute: (_: string, value: boolean) => { pushed = value; },
  } as unknown as HTMLDialogElement;
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => header }));
  const stop = watchClose(node, viewport);
  expect(pushed).toBe(false);
  top = "21px";
  viewport.dispatchEvent(new Event("scroll"));
  expect(pushed).toBe(false);
  top = "180px";
  viewport.dispatchEvent(new Event("scroll"));
  expect(pushed).toBe(true);
  header = "";
  viewport.dispatchEvent(new Event("resize"));
  expect(pushed).toBe(false);
  stop();
  header = "21px";
  viewport.dispatchEvent(new Event("scroll"));
  expect(pushed).toBe(false);
});

it("keeps the field focused through the close press and closes only on click", () => {
  viewer("Ari", node => {
    const button = node.props.children.props.children[1].props.children[1];
    const preventDefault = vi.fn();
    node.props.ref.current = { hasAttribute: (name: string) => name === "data-pushed" };
    button.props.onPointerDown({ preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(button.props.onClick).not.toHaveBeenCalled();
    button.props.onClick();
    expect(button.props.onClick).toHaveBeenCalledOnce();
  });
  const html = renderToStaticMarkup(<GroupProvider group={group}>
    <PhotoViewer posts={[post]} start={{ post: post.id }} onClose={vi.fn()} />
  </GroupProvider>);
  expect(html.match(/data-viewer-close/g)).toHaveLength(1);
});

it("anchors the last fully visible landscape comment before the list shrinks on opening and reopening", () => {
  let resize!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("getComputedStyle", () => ({ position: "absolute" }));
  const column = Object.assign(new EventTarget(), {
    style: { removeProperty: vi.fn() }, clientHeight: 176, scrollTop: 0, contains: () => true,
    closest() { return this.clientHeight < 176 ? {} : null; },
    getBoundingClientRect() { return { top: 0, bottom: this.clientHeight }; },
    scrollTo(_: number, y: number) { this.scrollTop = Math.max(0, y); },
  });
  const rows = Array.from({ length: 14 }, (_, i) => ({
    id: String(i + 1), getClientRects: () => [{}],
    getBoundingClientRect: () => ({ top: i * 44 - column.scrollTop, bottom: (i + 1) * 44 - column.scrollTop }),
  } as unknown as Element));
  const stop = watchColumn(column as unknown as HTMLElement, {} as HTMLElement);
  for (const [scroll, reply, wanted] of [[0, undefined, 4], [154, undefined, 7], [0, "2", 2]] as const) {
    column.scrollTop = scroll;
    const detail = keyboardTarget(column.getBoundingClientRect(), rows, reply);
    column.dispatchEvent(new CustomEvent("commentfocus", { detail }));
    for (const height of [170, 150, 130, 110]) {
      column.clientHeight = height;
      resize();
    }
    expect(detail).toBe(rows[wanted - 1]);
    expect(detail?.getBoundingClientRect().bottom).toBe(reply ? 88 : 98);
    column.clientHeight = 176;
    resize();
    expect(column.scrollTop).toBe(scroll);
  }
  stop();
});

it.each([4, 14])("keeps landscape comment %i above the send error through reopen and respects manual scrolling", number => {
  let resize!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("getComputedStyle", () => ({ position: "absolute" }));
  let keyboard = true;
  let failed = false;
  const error = {
    style: { setProperty: vi.fn() },
    getBoundingClientRect: () => ({ top: column.clientHeight - 2 }),
  };
  const column = Object.assign(new EventTarget(), {
    style: { removeProperty: vi.fn() }, clientHeight: 110, scrollTop: (number - 4) * 44,
    contains: () => true, closest: () => keyboard ? {} : null,
    nextElementSibling: { querySelector: () => failed ? error : null },
    getBoundingClientRect() { return { top: 0, bottom: this.clientHeight }; },
    scrollTo(_: number, y: number) { this.scrollTop = Math.max(0, y); },
  });
  const detail = {
    getClientRects: () => [{}],
    getBoundingClientRect: () => ({ top: (number - 1) * 44 - column.scrollTop, bottom: number * 44 - column.scrollTop }),
  };
  const gap = () => error.getBoundingClientRect().top - detail.getBoundingClientRect().bottom;
  const stop = watchColumn(column as unknown as HTMLElement, {} as HTMLElement);
  column.dispatchEvent(new CustomEvent("commentfocus", { detail }));
  failed = true;
  column.clientHeight = 83;
  resize();
  expect(gap()).toBe(12);
  keyboard = false;
  column.clientHeight = 176;
  resize();
  column.dispatchEvent(new CustomEvent("commentfocus", { detail }));
  keyboard = true;
  column.clientHeight = 50;
  resize();
  expect(detail.getBoundingClientRect().top).toBe(0);
  expect(gap()).toBe(4);
  expect(error.style.setProperty).toHaveBeenLastCalledWith("--comment-cover", "-4px");
  column.clientHeight = 83;
  resize();
  expect(gap()).toBe(12);
  failed = false;
  column.clientHeight = 110;
  resize();
  expect(detail.getBoundingClientRect().bottom).toBe(98);
  for (const heights of [[83], [83, 64], [83, 64, 56]]) {
    failed = true;
    for (const height of heights) {
      column.clientHeight = height;
      resize();
      expect(gap()).toBe(Math.min(12, height - 46));
    }
    resize();
    failed = false;
    column.clientHeight = 110;
    resize();
    expect(detail.getBoundingClientRect().bottom).toBe(98);
  }
  // Reply pressed on the comment that already stands in place above the error.
  failed = true;
  column.clientHeight = 83;
  resize();
  column.dispatchEvent(new Event("pointerdown"));
  column.dispatchEvent(new CustomEvent("commentfocus", { detail }));
  expect(gap()).toBe(12);
  failed = false;
  column.clientHeight = 110;
  resize();
  expect(detail.getBoundingClientRect().bottom).toBe(98);
  column.clientHeight = 140;
  resize();
  expect(detail.getBoundingClientRect().bottom).toBe(98);
  failed = true;
  column.clientHeight = 83;
  resize();
  column.dispatchEvent(new Event("wheel"));
  column.scrollTop = 15;
  failed = false;
  column.clientHeight = 110;
  resize();
  expect(column.scrollTop).toBe(15);
  stop();
});
