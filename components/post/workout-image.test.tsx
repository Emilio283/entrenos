import { isValidElement } from "react";
import { expect, test, vi } from "vitest";
import { WorkoutImage } from "./workout-image";

let failed: string[] = [];
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useState: () => [failed, (update: (old: string[]) => string[]) => { failed = update(failed); }],
}));

test("a deleted photo falls back to the type and a missing type leaves no broken frame", () => {
  function load(photo: string) {
    const image = WorkoutImage({ photo, fallback: "/gym.jpg", children: "No photo" });
    if (!isValidElement<{ src: string; onError: () => void }>(image)) return image;
    image.props.onError();
    return image.props.src;
  }
  expect(load("a")).toBe("/api/photos/a");
  expect(load("a")).toBe("/gym.jpg");
  expect(load("a")).toBe("No photo");
  expect(load("b")).toBe("/api/photos/b");
});
