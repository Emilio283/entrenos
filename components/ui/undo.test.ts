import { expect, it, vi } from "vitest";
import { remaining } from "./undo";

it("expires separate offers independently while keeping an undo in progress", () => {
  const offer = { text: "Removed", undo: vi.fn(), id: 1, expires: 6000 };
  const next = { ...offer, id: 2, expires: 7000 };
  const pending = { ...offer, id: 3, expires: Infinity };
  const queue = [offer, next, pending];
  expect(remaining(queue, 5999)).toEqual(queue);
  expect(remaining(queue, 6000)).toEqual([next, pending]);
  expect(remaining(queue, 7000)).toEqual([pending]);
});
