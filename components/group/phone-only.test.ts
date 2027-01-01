import { afterEach, expect, it, vi } from "vitest";
import { GroupHome } from "./phone-only";

vi.mock("react", () => ({ useSyncExternalStore: (_: unknown, read: () => boolean) => read() }));
afterEach(() => vi.unstubAllGlobals());

it.each([899, 899.5, 900, 901])("selects exactly one screen at %i CSS pixels", width => {
  vi.stubGlobal("window", { matchMedia: (query: string) => {
    expect(query).toBe("(min-width: 900px)");
    return { matches: width >= 900 };
  } });
  expect(GroupHome({ phone: "camera", wide: "dashboard" })).toBe(width < 900 ? "camera" : "dashboard");
});
