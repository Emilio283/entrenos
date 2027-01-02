import sharp from "sharp";
import { expect, test, vi } from "vitest";
import { shrink } from "./client/image";
import { cleanPhoto } from "./clean-photo";
import { photoSize, typePhoto, workoutPhoto } from "./photo-size";

test.each([
  [3024, 4032, 1200, 1600],
  [4032, 3024, 1600, 1200],
  [1170, 9000, 720, 5538],
  [9000, 1170, 5538, 720],
  [6000, 8000, 1200, 1600],
  [300, 200, 300, 200],
  [300, 4000, 300, 4000],
  [1000, 50000, 320, 16000],
])("workout %i × %i becomes %i × %i", (w, h, width, height) => {
  expect(photoSize(w, h)).toEqual({ width, height });
  expect(photoSize(width, height)).toEqual({ width, height });
  expect(width * height).toBeLessThanOrEqual(workoutPhoto.pixels);
});

test("type photos keep the existing ordinary dimensions and their smaller pixel budget", () => {
  expect(photoSize(4032, 3024, typePhoto)).toEqual({ width: 960, height: 720 });
  expect(photoSize(1920, 1080, typePhoto)).toEqual({ width: 960, height: 540 });
  const size = photoSize(720, 9000, typePhoto);
  expect(size.width * size.height).toBeLessThanOrEqual(typePhoto.inputPixels);
});

test.each([workoutPhoto, typePhoto])("canvas retries above $bytes bytes without reducing resolution", async limits => {
  const drawImage = vi.fn();
  const toBlob = vi.fn((done: (blob: Blob) => void) => done({ size: limits.bytes + 1 } as Blob));
  toBlob.mockImplementationOnce(done => done({ size: limits.bytes + 1 } as Blob))
    .mockImplementationOnce(done => done({ size: limits.bytes } as Blob));
  const canvas = { getContext: () => ({ drawImage }), toBlob };
  vi.stubGlobal("Image", class { naturalWidth = 1170; naturalHeight = 9000; async decode() {} });
  vi.stubGlobal("document", { createElement: () => canvas });
  try {
    await expect(shrink(new Blob(), limits)).resolves.toMatchObject({ size: limits.bytes });
    expect(drawImage).toHaveBeenCalledExactlyOnceWith(expect.anything(), 0, 0, 720, 5538);
    expect(toBlob).toHaveBeenNthCalledWith(1, expect.any(Function), "image/jpeg", 0.86);
    expect(toBlob).toHaveBeenNthCalledWith(2, expect.any(Function), "image/jpeg", 0.76);
    await expect(shrink(new Blob(), limits)).rejects.toMatchObject({ code: "too_large" });
  } finally { vi.unstubAllGlobals(); }
});

test.each([workoutPhoto, typePhoto])("server keeps the long screenshot at $bytes bytes or less", async limits => {
  const data = await sharp({ create: { width: 720, height: 5538, channels: 3, background: "white" } })
    .jpeg().toBuffer();
  const clean = await cleanPhoto(Uint8Array.from(data).buffer, limits);
  expect(clean?.length).toBeLessThanOrEqual(limits.bytes);
  expect(await sharp(clean).metadata()).toMatchObject({ width: 720, height: 5538 });
});

test("server retries a large JPEG at lower quality without changing its dimensions", async () => {
  const pixels = Buffer.from(Array.from({ length: 256 * 256 }, (_, i) => (i * 73 + i * i) % 256));
  const source = await sharp(pixels, { raw: { width: 256, height: 256, channels: 1 } })
    .jpeg({ quality: 95 }).toBuffer();
  const full = await sharp(source).jpeg({ quality: 90 }).toBuffer();
  const bytes = full.length - 1;
  const clean = await cleanPhoto(Uint8Array.from(source).buffer, { ...workoutPhoto, bytes });
  expect(clean?.length).toBeLessThanOrEqual(bytes);
  expect(await sharp(clean).metadata()).toMatchObject({ width: 256, height: 256 });
});
