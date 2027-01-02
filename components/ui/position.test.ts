import { expect, it, vi } from "vitest";
import { followAnchor, position } from "./position";

const anchor = { top: 500, right: 900, bottom: 544 };

it("aligns the menu to its trigger, flipping above if needed", () => {
  expect(position("menu", anchor, 214, 110, 1024, 800)).toEqual({ left: 686, top: 548 });
  expect(position("menu", anchor, 214, 110, 1024, 600)).toEqual({ left: 686, top: 386 });
});

it("keeps the panel below its button and inside the viewport", () => {
  expect(position("panel", anchor, 380, 400, 900, 800)).toEqual({ left: 510, top: 544 });
  expect(position("menu", { ...anchor, right: 40 }, 214, 110, 900, 800).left).toBe(8);
});

it("fits a 360px phone at either edge and opens toward the available space", () => {
  expect(position("menu", { right: 360, top: 580, bottom: 624 }, 270, 106, 360, 640))
    .toEqual({ left: 82, top: 470 });
  expect(position("menu", { right: 44, top: 8, bottom: 52 }, 270, 106, 360, 640))
    .toEqual({ left: 8, top: 56 });
  expect(position("menu", { right: 330, top: 60, bottom: 104 }, 270, 200, 360, 280))
    .toEqual({ left: 60, top: 72 });
});

it("keeps the profile menu below its title within the desktop content and restores phone placement", () => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("innerHeight", 800);
  vi.stubGlobal("innerWidth", 1440);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const styles = new Map<string, string>();
  const menu = {
    offsetWidth: 320, offsetHeight: 900,
    style: { setProperty: styles.set.bind(styles) },
  } as unknown as HTMLElement;
  let left = 308, right = 1332, title = 352;
  const button = {
    closest: () => ({ getBoundingClientRect: () => ({ left, right }) }),
    getBoundingClientRect: () => ({ left: title, right: title + 130, width: 130, top: 12, bottom: 56 }),
  } as unknown as Element;
  const stop = followAnchor(menu, button, "menu", "start");
  try {
    expect(styles.get("--left")).toBe("352px");
    expect(styles.get("--top")).toBe("60px");
    expect(styles.get("--origin")).toBe("top left");
    for (const [width, start, end, trigger, expected] of [
      [900, 90, 882, 134, 134], [1024, 218, 1006, 262, 262],
      [1024, 218, 1006, 800, 686], [900, 90, 882, 70, 90],
      [390, 18, 372, 62, 8],
    ]) {
      vi.stubGlobal("innerWidth", width);
      [left, right, title] = [start, end, trigger];
      window.dispatchEvent(new Event("resize"));
      expect(styles.get("--left")).toBe(expected + "px");
    }
    expect(styles.get("--origin")).toBe("119px 100%");
  } finally {
    stop();
    vi.unstubAllGlobals();
  }
});
