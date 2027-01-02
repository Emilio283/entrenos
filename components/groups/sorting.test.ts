import { expect, test, vi } from "vitest";
import { destination, displacement, edgeSpeed, lift, reorder, settle, position } from "./sorting";

const slots = [{ y: 0, h: 58 }, { y: 58, h: 78 }, { y: 136, h: 58 }];

test("a lifted row reaches its neighbour within one pixel of the middle", () => {
  expect(destination(slots, 0, 66.99)).toBe(0);
  expect(destination(slots, 0, 67)).toBe(1);
  expect(destination(slots, 2, -66.99)).toBe(2);
  expect(destination(slots, 2, -67)).toBe(1);
  expect(destination(slots, 1, 1000)).toBe(2);
  expect(destination(slots, 1, -1000)).toBe(0);
});

test("fractional edge scrolling reaches both end slots", () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({ y: i * 58, h: 58 }));
  expect(destination(rows, 0, 289.906)).toBe(5);
  expect(destination(rows, 5, -289.906)).toBe(0);
});

test("neighbours yield one row and the fixed last entry never moves", () => {
  expect(displacement(slots, 1, 2, 2)).toBe(-78);
  expect(displacement(slots, 1, 0, 0)).toBe(78);
  expect(displacement(slots, 1, 2, 0)).toBe(0);
  expect(displacement(slots, 1, 2, 1)).toBe(58);
  const rows = ["a","b","c","otro"].map(id => ({ id }));
  expect(reorder(rows, { id: "a", index: 2 }).map(x => x.id)).toEqual(["b","c","a","otro"]);
  for (const [id, index] of [["otro", 0], ["a", 3], ["a", -1], ["gone", 1], ["b", 1]] as const) {
    expect(reorder(rows, { id, index })).toBe(rows);
  }
});

test("only viewport edges scroll and speed is capped", () => {
  expect([0,55,56,200,744,745,800].map(y => edgeSpeed(y, 800))).toEqual([-16,-1,0,0,0,1,16]);
});

test("reduced motion and missing Web Animations both settle immediately", () => {
  const node = { getBoundingClientRect: () => ({ top: 50 }), animate: vi.fn() };
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  try {
    settle(new Map([[node as unknown as HTMLElement, 10]]));
    expect(node.animate).not.toHaveBeenCalled();
    settle(new Map([[{} as HTMLElement, 10]]));
  } finally { vi.unstubAllGlobals(); }
});

function dragFixture(reduce: boolean) {
  const root = new EventTarget();
  vi.stubGlobal("window", root);
  vi.stubGlobal("matchMedia", () => ({ matches: reduce }));
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 42));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const children = [0,1,2,3].map(index => ({
    style: { transform: "" }, dataset: {}, offsetTop: index * 58, offsetHeight: 58,
    getBoundingClientRect: () => ({ top: index * 58 }),
  }));
  const list = { children, dataset: {}, getBoundingClientRect: () => ({ top: 0 }) };
  const grip = Object.assign(new EventTarget(), {
    parentElement: Object.assign(children[0], { parentElement: list }),
    focus: vi.fn(), setAttribute: vi.fn(), scrollIntoView: vi.fn(), setPointerCapture: vi.fn(),
    hasPointerCapture: () => true, releasePointerCapture: vi.fn(),
  });
  const finish = vi.fn(), announce = vi.fn();
  const start = (pointer?: PointerEvent) => lift(grip as unknown as HTMLButtonElement, announce, finish, pointer);
  const key = (key: string, repeat = false) => root.dispatchEvent(Object.assign(new Event("keydown"), { key, repeat }));
  const pointer = (type: string, y = 0) => grip.dispatchEvent(Object.assign(new Event(type), { pointerId: 2, clientY: y }));
  return { root, list, children, grip, start, key, pointer, finish, announce };
}

test.each(["Escape", "Tab", " ", "Enter"])("keyboard drag finishes once on %s", key => {
  const f = dragFixture(false);
  try {
    f.start();
    f.key("ArrowDown");
    f.key(" ", true);
    expect(f.finish).not.toHaveBeenCalled();
    expect(f.announce).toHaveBeenLastCalledWith(1);
    f.key(key);
    f.key(key);
    expect(f.finish).toHaveBeenCalledExactlyOnceWith(["Escape", "Tab"].includes(key) ? 0 : 1, expect.any(Map));
    expect(f.grip.setAttribute).toHaveBeenLastCalledWith("aria-pressed", "false");
  } finally { vi.unstubAllGlobals(); }
});

test.each([true, false])("pointer capture, direct Y and cancellation with reduced motion %s", reduce => {
  const f = dragFixture(reduce);
  try {
    f.start({ clientY: 10, pointerId: 2 } as PointerEvent);
    expect(f.grip.setPointerCapture).toHaveBeenCalledWith(2);
    f.pointer("pointermove", 80);
    expect(f.children[0].style.transform).toBe(reduce ? "translateY(58px)" : "translateY(70px)");
    expect(f.children[1].style.transform).toBe("translateY(-58px)");
    expect(f.children[3].style.transform).toBe("");
    f.pointer("pointercancel");
    f.pointer("lostpointercapture");
    f.pointer("pointerup", 130);
    expect(f.finish).toHaveBeenCalledExactlyOnceWith(0, expect.any(Map));
    expect(f.children.every(row => !row.style.transform)).toBe(true);
    f.start({ clientY: 0, pointerId: 2 } as PointerEvent);
    f.pointer("pointerup", 800);
    expect(f.finish).toHaveBeenLastCalledWith(2, expect.any(Map));
  } finally { vi.unstubAllGlobals(); }
});

test("moving focus away cancels a keyboard lift", () => {
  const f = dragFixture(false);
  try {
    f.start();
    f.key("ArrowDown");
    f.grip.dispatchEvent(new Event("blur"));
    f.key("Enter");
    expect(f.finish).toHaveBeenCalledExactlyOnceWith(0, expect.any(Map));
  } finally { vi.unstubAllGlobals(); }
});

test("edge frames stop at the last movable slot even with the pointer beyond the window", () => {
  const f = dragFixture(false);
  let top = 0;
  let tick = () => {};
  vi.stubGlobal("requestAnimationFrame", (next: () => void) => { tick = next; return 42; });
  vi.stubGlobal("innerHeight", 800);
  Object.assign(f.root, { scrollBy: (_: number, dy: number) => { top -= dy; } });
  f.list.getBoundingClientRect = () => ({ top });
  try {
    f.start({ clientY: 790, pointerId: 2 } as PointerEvent);
    for (let i = 0; i < 20; i++) tick();
    expect(top).toBe(-116);
    f.pointer("pointermove", 999);
    tick();
    expect(f.children[0].style.transform).toBe("translateY(116px)");
    expect(top).toBe(-116);
    f.pointer("pointermove", -100);
    expect(f.children[0].style.transform).toBe("translateY(0px)");
    f.pointer("pointercancel");
  } finally { vi.unstubAllGlobals(); }
});

test("long type lists scroll inside their own edges and keep the lifted type under the pointer", () => {
  const f = dragFixture(false);
  let tick = () => {};
  vi.stubGlobal("requestAnimationFrame", (next: () => void) => { tick = next; return 42; });
  vi.stubGlobal("innerHeight", 800);
  const list = Object.assign(f.list, {
    getBoundingClientRect: () => ({ top: 200, bottom: 500 }),
    scrollTop: 10, clientHeight: 300, scrollHeight: 640,
    scrollBy: (_: number, dy: number) => { list.scrollTop += dy; },
  });
  try {
    f.start({ clientY: 490, pointerId: 2 } as PointerEvent);
    for (let i = 0; i < 20; i++) tick();
    expect(list.scrollTop).toBe(126);
    expect(f.children[0].style.transform).toBe("translateY(116px)");
    f.pointer("pointerup", 490);
    expect(f.finish).toHaveBeenCalledExactlyOnceWith(2, expect.any(Map));
  } finally { vi.unstubAllGlobals(); }
});

test("an open undo line takes space but no position", () => {
  const rows = [true, false, true, true];
  expect([0, 1, 2, 3].map(to => position(rows, 0, to))).toEqual([0, 0, 1, 2]);
  expect([0, 1, 2, 3].map(to => position(rows, 3, to))).toEqual([0, 1, 1, 2]);
});
