import { expect, it } from "vitest";
import { selectedDay } from "@/lib/data";

it("accepts past calendar dates but defaults invalid or future links to today", () => {
  const today = "2028-03-01";
  expect(selectedDay("2028-02-29", today)).toBe("2028-02-29");
  for (const value of [null, "2027-02-29", "2028-03-02", "2026-13-40", "invalid"]) {
    expect(selectedDay(value, today)).toBe(today);
  }
});
