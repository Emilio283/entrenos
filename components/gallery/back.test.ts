import { expect, it } from "vitest";
import { canGoBack } from "./back";

it("only goes back to a known Entrenos page", () => {
  const location = { origin: "https://example.test" };
  const from = (url: string | null) => canGoBack({
    location, navigation: { currentEntry: { index: 1 }, entries: () => [{ url }, {}, {}] },
  });
  expect(canGoBack({ location })).toBe(false);
  expect(from(null)).toBe(false);
  expect(from("https://outside.test/g/one")).toBe(false);
  expect(from(location.origin + "/api/auth/logout")).toBe(false);
  expect(from(location.origin + "/g/one/galeria")).toBe(true);
  expect(from(location.origin + "/")).toBe(true);
});
