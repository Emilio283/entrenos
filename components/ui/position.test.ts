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

it("fits a 360px phone at either edge and opens toward the available space", () => {
  expect(position("menu", { right: 360, top: 580, bottom: 624 }, 270, 106, 360, 640))
    .toEqual({ left: 82, top: 470 });
  expect(position("menu", { right: 44, top: 8, bottom: 52 }, 270, 106, 360, 640))
    .toEqual({ left: 8, top: 56 });
  expect(position("menu", { right: 330, top: 60, bottom: 104 }, 270, 200, 360, 280))
    .toEqual({ left: 60, top: 72 });
});
