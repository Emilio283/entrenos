import { expect, it } from "vitest";
import { selectedDay } from "@/lib/data";
import { dayStep, endsDrag, swipeAxis, swipeOffset, swipeStep } from "./date";
import { workoutTime } from "./dates";

it("opens a valid past date, rejecting future and invalid date links", () => {
  const today = "2028-03-01";
  expect(selectedDay("2028-02-29", today)).toBe("2028-02-29");
  for (const value of [null, "2027-02-29", "2028-03-02", "2025-12-31", "2026-13-40", "bad"]) {
    expect(selectedDay(value, today)).toBe(today);
  }
});

it("uses the browser clock for the same instant as the viewer", () => {
  const at = new Date("2026-12-31T13:00:00Z");
  expect(workoutTime("en-US").format(at)).toBe(new Intl.DateTimeFormat("en-US", { timeStyle: "short" }).format(at));
});

it("keeps the day within the available range, including repeated steps", () => {
  const today = "2026-01-03";
  expect(dayStep(today, 1, today)).toBe(today);
  expect(dayStep("2026-01-01", -1, today)).toBe("2026-01-01");
  expect(dayStep(dayStep(today, -1, today), -1, today)).toBe("2026-01-01");
});

it("gives vertical scrolling priority, resists a boundary and returns after a short swipe", () => {
  expect(swipeAxis(7, 4)).toBeUndefined();
  expect(swipeAxis(12, 10)).toBe("y");
  expect(swipeAxis(-20, 10)).toBe("x");
  expect(swipeOffset(-100, true)).toBe(-16);
  expect(swipeOffset(90, false)).toBe(90);
  expect(swipeStep(96, 390)).toBe(0);
  expect(swipeStep(97, 390)).toBe(-1);
  expect(swipeStep(-90, 320)).toBe(1);
});

it("keeps swipe navigation without moving the page under reduced motion", () => {
  expect(swipeOffset(100, false, true)).toBeUndefined();
  expect(swipeOffset(100, true, true)).toBeUndefined();
  expect(swipeStep(100, 390)).toBe(-1);
});

it("keeps a finger's drag when the touched element gives the pointer to the page", () => {
  const page = new EventTarget();
  expect(endsDrag({ type: "lostpointercapture", target: new EventTarget() }, page)).toBe(false);
  expect(endsDrag({ type: "lostpointercapture", target: page }, page)).toBe(true);
  expect(endsDrag({ type: "pointerup", target: new EventTarget() }, page)).toBe(true);
});
