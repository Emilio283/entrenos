import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { selectedDay } from "@/lib/data";
import { dayStep, endsDrag, feedDay, useDates, swipeAxis, swipeOffset, swipeStep } from "./date";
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

it("reaches a teammate’s next day by swipe and link without moving today", () => {
  const today = "2026-12-31";
  const latest = "2027-01-01";
  expect(dayStep(today, 1, today, latest)).toBe(latest);
  expect(dayStep(latest, 1, today, latest)).toBe(latest);
  expect(dayStep(latest, -1, today, latest)).toBe(today);
  expect(feedDay(latest, today, latest)).toBe(latest);
  for (const value of [null, "2027-01-02", "2026-02-29"])
    expect(feedDay(value, today, latest)).toBe(today);
});

vi.mock("@/components/group/context", () => ({
  useGroup: () => ({ today: "2026-12-31", timeZone: "America/Montevideo" }),
}));

it("uses the same local day and time for a workout sent from Madrid on January 1", () => {
  const at = "2026-12-31T23:30:00Z";
  function Timestamp() {
    const { stamp, time } = useDates();
    return stamp(at) + " " + time(at);
  }
  expect(renderToStaticMarkup(createElement(Timestamp))).toMatch(/Today 8:30\sPM/);
});

it("keeps a finger's drag when the touched element gives the pointer to the page", () => {
  const page = new EventTarget();
  expect(endsDrag({ type: "lostpointercapture", target: new EventTarget() }, page)).toBe(false);
  expect(endsDrag({ type: "lostpointercapture", target: page }, page)).toBe(true);
  expect(endsDrag({ type: "pointerup", target: new EventTarget() }, page)).toBe(true);
});
