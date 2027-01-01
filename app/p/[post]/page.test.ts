import { expect, it } from "vitest";
import { metadata } from "./page";

it("uses only the app name for public previews", () => {
  expect(metadata).toEqual({ title: "Entrenos", openGraph: { title: "Entrenos" } });
});
