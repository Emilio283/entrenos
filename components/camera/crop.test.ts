import { expect, test, vi } from "vitest";
import { crop, drawFrame } from "./crop";

test("capture exactly the centered cover preview", () => {
  expect(crop(1920, 1080, 360, 540)).toEqual([600, 0, 720, 1080]);
  expect(crop(1080, 1920, 540, 360)).toEqual([0, 600, 1080, 720]);
  expect(crop(1600, 1200, 400, 300)).toEqual([0, 0, 1600, 1200]);
});

test.each([["scaleX(-1)", true], ["", false]])("the photo looks like the preview: %s", (transform, mirrored) => {
  const source = {
    videoWidth: 1920, videoHeight: 1080, style: { transform },
    getBoundingClientRect: () => ({ width: 360, height: 540 }),
  } as HTMLVideoElement;
  const context = { drawImage: vi.fn(), translate: vi.fn(), scale: vi.fn() };
  const canvas = { getContext: () => context } as unknown as HTMLCanvasElement;
  drawFrame(source, canvas);
  expect(context.translate.mock.calls).toEqual(mirrored ? [[720, 0]] : []);
  expect(context.scale.mock.calls).toEqual(mirrored ? [[-1, 1]] : []);
  expect(context.drawImage).toHaveBeenCalledWith(source, 600, 0, 720, 1080, 0, 0, 720, 1080);
});
