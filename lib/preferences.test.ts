import { expect, it, vi } from "vitest";
import { currentAccount } from "./access";
import { startupLanguage } from "./preferences";

let browser: string;
let language: string | null;
vi.mock("./access", () => ({ currentAccount: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "accept-language": browser }),
  cookies: async () => ({ get: (name: string) => name === "language" && { value: language } }),
}));

it.each([
  ["es-UY", null, "es"],
  ["en-US", null, "en"],
  ["en-US", "es", "es"],
  ["es-UY", "en", "en"],
])("localizes startup for %s with device choice %s before account data", async (header, saved, expected) => {
  browser = header!;
  language = saved;
  expect(await startupLanguage()).toBe(expected);
  expect(currentAccount).not.toHaveBeenCalled();
});
