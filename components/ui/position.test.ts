import { expect, it } from "vitest";
import { position } from "./position";

const anchor = { top: 500, right: 900, bottom: 544 };

it("aligns the menu to its trigger, flipping above if needed", () => {
  expect(position("menu", anchor, 214, 110, 1024, 800)).toEqual({ left: 686, top: 548 });
  expect(position("menu", anchor, 214, 110, 1024, 600)).toEqual({ left: 686, top: 386 });
});

it("keeps the panel below its button and inside the viewport", () => {
  expect(position("panel", anchor, 380, 400, 900, 800)).toEqual({ left: 510, top: 544 });
  expect(position("menu", { ...anchor, right: 40 }, 214, 110, 900, 800).left).toBe(8);
});
