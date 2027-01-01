import { expect, test } from "vitest";
import { crop } from "./crop";

test("capture exactly the centered cover preview", () => {
  expect(crop(1920, 1080, 360, 540)).toEqual([600, 0, 720, 1080]);
  expect(crop(1080, 1920, 540, 360)).toEqual([0, 600, 1080, 720]);
  expect(crop(1600, 1200, 400, 300)).toEqual([0, 0, 1600, 1200]);
});
