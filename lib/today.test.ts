import { afterEach, expect, test, vi } from "vitest";
import { requestTimeZone, today } from "./today";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ io: async () => {} }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test.each([
  ["development", ".data", "2026-11-28"],
  ["development", "", "2026-12-31"],
  ["production", ".data", "2026-12-31"],
] as const)("sample date in %s with local directory '%s'", async (mode, directory, expected) => {
  vi.useFakeTimers().setSystemTime(new Date("2027-01-01T01:00:00Z"));
  vi.stubEnv("NODE_ENV", mode);
  vi.stubEnv("LOCAL_DATA_DIR", directory);
  vi.stubEnv("SAMPLE_DATE", "2026-11-28");
  expect(await today()).toBe(expected);
  expect(await requestTimeZone()).toBe(expected === "2026-11-28" ? undefined : "America/Montevideo");
});
