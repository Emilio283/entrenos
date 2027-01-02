import type { MouseEvent } from "react";
import { expect, it } from "vitest";
import { pressedOutside, startPress } from "./press-outside";

const panel = { getBoundingClientRect: () => ({ left: 100, right: 200, top: 100, bottom: 200 }) };
const at = (point: number, target: object = panel) =>
  ({ target, currentTarget: panel, clientX: point, clientY: point }) as unknown as MouseEvent<HTMLElement>;

it.each([[50, 50, true], [150, 50, false], [50, 150, false], [150, 150, false]])(
  "pressed at %i and released at %i counts as outside: %s", (from, to, expected) => {
    startPress(at(from));
    expect(pressedOutside(at(to))).toBe(expected);
  });

it("ignores presses outside a panel opened on top", () => {
  startPress(at(50, {}));
  expect(pressedOutside(at(50, {}))).toBe(false);
});
