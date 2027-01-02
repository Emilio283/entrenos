import { expect, it, vi } from "vitest";
import { canSaveCrop, crop, decodeCrop, drawCrop } from "./crop";

it("centres landscape and portrait photos and clamps drags at any zoom", () => {
  expect(crop(800,400,1,0,0)).toEqual({left:200,top:0,size:400});
  expect(crop(400,800,1,0,0)).toEqual({left:0,top:200,size:400});
  expect(crop(400,800,2,900,-900)).toEqual({left:0,top:600,size:200});
});

it("paints white behind every crop before a transparent image is drawn", () => {
  const operations: string[] = [];
  const ctx = {
    fillStyle: "",
    fillRect: (...args: number[]) => operations.push(ctx.fillStyle, args.join(",")),
    drawImage: () => operations.push("image"),
  };
  drawCrop(ctx, {} as HTMLImageElement, crop(800,400,1,0,0));
  expect(operations).toEqual(["#fff","0,0,512,512","image"]);
});

it("decodes a 13 MB original and never enables saving a stale preview after a failed choice", async () => {
  const large = new File([new Uint8Array(13 * 1024 * 1024)], "phone.jpg");
  const broken = new File(["bad"], "broken.jpg");
  const decode = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("invalid"));
  vi.stubGlobal("Image", class { width = 6048; height = 8064; decode = decode; });
  try {
    const preview = await decodeCrop(large);
    expect(canSaveCrop(preview, large, large)).toBe(true);
    expect(crop(preview.width, preview.height, 1, 0, 0).size).toBe(6048);
    expect(canSaveCrop(preview, broken, large)).toBe(false);
    await expect(decodeCrop(broken)).rejects.toThrow("invalid");
    expect(canSaveCrop(preview, broken, large)).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});
