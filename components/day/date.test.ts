import { expect, it } from "vitest";
import { selectedDay } from "@/lib/data";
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
