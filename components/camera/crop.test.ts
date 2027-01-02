import { expect, test, vi } from "vitest";
import { crop, drawFrame } from "./crop";

test("capture exactly the centered cover preview", () => {
  expect(crop(1920, 1080, 360, 540)).toEqual([600, 0, 720, 1080]);
  expect(crop(1080, 1920, 540, 360)).toEqual([0, 600, 1080, 720]);
  expect(crop(1600, 1200, 400, 300)).toEqual([0, 0, 1600, 1200]);
});

test("a mirrored front preview draws the same centered, unflipped source into the photo", () => {
  const source = {
    videoWidth: 1920, videoHeight: 1080, style: { transform: "scaleX(-1)" },
    getBoundingClientRect: () => ({ width: 360, height: 540 }),
  } as HTMLVideoElement;
  const drawImage = vi.fn();
  const canvas = { getContext: () => ({ drawImage }) } as unknown as HTMLCanvasElement;
  drawFrame(source, canvas);
  expect(drawImage).toHaveBeenCalledWith(source, 600, 0, 720, 1080, 0, 0, 720, 1080);
});
