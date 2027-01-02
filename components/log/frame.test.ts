import { expect, it, vi } from "vitest";
import { framePhoto, previousCount } from "./frame";

it("covers the entire finder and aligns centers before settling", () => {
  const box = { left: 16, top: 62, width: 358, height: 200 };
  const animate = vi.fn();
  const frame = { animate, getBoundingClientRect: () => box } as unknown as HTMLElement;
  const finder = { left: 0, top: 120, width: 390, height: 600 };
  framePhoto(frame, finder, { duration: 280 });
  expect(animate.mock.calls[0][0][0].transform).toBe("translate(0px, 258px) scale(3)");
  framePhoto(frame, finder, { duration: 0 });
  framePhoto(frame, undefined, { duration: 280 });
  expect(animate).toHaveBeenCalledOnce();
});

it("only counts a new participation in the workout year", () => {
  const saved = { id: "x", date: "2026-12-31", people: ["me"] };
  const posts = [{ ...saved, id: "a" }, { ...saved, id: "b", date: "2027-01-01" }];
  expect(previousCount(posts, saved, "me", false)).toBe(1);
  expect(previousCount(posts, saved, "me", true)).toBeUndefined();
  expect(previousCount([...posts, saved], saved, "me", false)).toBeUndefined();
  expect(previousCount(posts, saved, "other", false)).toBeUndefined();
});
