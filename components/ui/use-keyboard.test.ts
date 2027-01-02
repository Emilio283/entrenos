import { expect, test } from "vitest";
import { visibleArea } from "./use-keyboard";

test("a panel gets the part of the page that the keyboard leaves free", () => {
  expect(visibleArea({ height: 430, offsetTop: 0, scale: 1 }, 844)).toEqual({ top: 0, height: 430, bottom: 414 });
  expect(visibleArea({ height: 430, offsetTop: 300, scale: 1 }, 844)).toEqual({ top: 300, height: 430, bottom: 114 });
  expect(visibleArea({ height: 430, offsetTop: 420, scale: 1 }, 844)?.bottom).toBe(0);
});

test("without a keyboard, or zoomed in, panels keep their own place", () => {
  expect(visibleArea({ height: 844, offsetTop: 0, scale: 1 }, 844)).toBeNull();
  expect(visibleArea({ height: 780, offsetTop: 0, scale: 1 }, 844)).toBeNull();
  expect(visibleArea({ height: 430, offsetTop: 100, scale: 2 }, 844)).toBeNull();
});
