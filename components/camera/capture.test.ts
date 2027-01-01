import { expect, test, vi } from "vitest";
import { captureOnce } from "./capture";

test("hold the shutter through encoding and preparation, release on failure", async () => {
  const lock = { current: false };
  const prepare = vi.fn(async () => {});
  const first = captureOnce(lock, false, async () => { throw new Error("encoding"); });
  await captureOnce(lock, false, prepare);
  expect(prepare).not.toHaveBeenCalled();
  await expect(first).rejects.toThrow("encoding");
  await captureOnce(lock, false, prepare);
  expect(prepare).toHaveBeenCalledOnce();
});

test("a resumed draft must be discarded before a new capture", async () => {
  const prepare = vi.fn();
  await captureOnce({ current: false }, true, prepare);
  expect(prepare).not.toHaveBeenCalled();
});
