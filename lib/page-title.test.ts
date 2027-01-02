import { expect, it, vi } from "vitest";
import { preferences } from "./preferences";
import { pageTitle } from "./page-title";

vi.mock("./preferences", () => ({ preferences: vi.fn() }));

it.each([["es", "Galería · Entrenos"], ["en", "Gallery · Entrenos"]] as const)("names a page in %s", async (language, title) => {
  vi.mocked(preferences).mockResolvedValue({ language, theme: null, chosen: null });
  expect(await pageTitle(t => t.gallery.title)).toEqual({ title });
});
