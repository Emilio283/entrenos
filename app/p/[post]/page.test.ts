import { expect, it } from "vitest";
import { canLeave } from "./linked-post";
import { metadata } from "./page";

it("uses only the app name for public previews", () => {
  expect(metadata).toEqual({ title: "Entrenos", openGraph: { title: "Entrenos" } });
});

it("keeps undo available only for tagged participants who can leave", () => {
  const post = { mine: false, people: ["me"] };
  expect(canLeave(post, "me")).toBe(true);
  expect(canLeave(post, "other")).toBe(false);
  expect(canLeave({ ...post, mine: true }, "me")).toBe(false);
});
