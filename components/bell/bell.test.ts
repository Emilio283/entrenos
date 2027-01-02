import { expect, it } from "vitest";
import { responses } from "@/lib/text/responses";
import { isArrival, when } from "./bell";

it("uses elapsed time across midnight until the event is two days old", () => {
  const now = new Date("2027-01-03T00:30:00Z");
  const label = (minutes: number) => when(new Date(+now - minutes * 60000).toISOString(), "es-UY", now);
  expect(label(0)).toBe("ahora");
  expect(label(59)).toBe("hace 59 min");
  expect(label(60)).toBe("hace 1 h");
  expect(label(1439)).toBe("hace 23 h");
  expect(label(1440)).toBe("ayer");
  expect(label(2879)).toBe("ayer");
  expect(label(2880)).toBe(new Date(+now - 2880 * 60000).toLocaleDateString("es-UY", { day: "numeric", month: "short" }).replace(/\.$/, ""));
});

it("uses singular English for one additional reaction", () => {
  expect(responses.en.reacted("gym", "1")).toContain("and 1 other reacted");
  expect(responses.en.reacted("gym", "2")).toContain("and 2 others reacted");
});

it("rings only for a newly increased count after the initial load and stays quiet while reading", () => {
  expect(isArrival(undefined, 3, false)).toBe(false);
  expect(isArrival(3, 3, false)).toBe(false);
  expect(isArrival(3, 2, false)).toBe(false);
  expect(isArrival(3, 4, false)).toBe(true);
  expect(isArrival(3, 4, true)).toBe(false);
});
