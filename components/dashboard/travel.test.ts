import { afterEach, expect, it, vi } from "vitest";
import { travel } from "./travel";

vi.mock("../group/phone-only", () => ({ isDesktop: () => true }));

afterEach(() => vi.unstubAllGlobals());

it("knows the side also for the first group opened from the list", () => {
  const currentEntry = { index: 0 };
  const location = { pathname: "/" };
  vi.stubGlobal("window", { navigation: { currentEntry } });
  vi.stubGlobal("location", location);
  expect(travel()).toBe(0);
  currentEntry.index = 1;
  location.pathname = "/g/a";
  expect(travel()).toBe(1);
  currentEntry.index = 0;
  location.pathname = "/";
  expect(travel()).toBe(-1);
});
