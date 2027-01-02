import { afterEach, expect, it, vi } from "vitest";
import { currentDay, watchDay } from "./context";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ["2027-01-01T02:59:59.999Z", "2026-12-31", "2027-01-01"],
  ["2028-02-29T02:59:59.999Z", "2028-02-28", "2028-02-29"],
])("updates a visible group at midnight from %s and releases the timer", (instant, before, after) => {
  vi.useFakeTimers().setSystemTime(new Date(instant));
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", new EventTarget());
  let today = currentDay(before, "America/Montevideo");
  expect(today).toBe(before);
  const stop = watchDay(() => { today = currentDay(before, "America/Montevideo"); });
  vi.advanceTimersByTime(1);
  expect(today).toBe(after);
  expect(currentDay(before)).toBe(before);
  stop();
  expect(vi.getTimerCount()).toBe(0);
});
