import { expect, it } from "vitest";
import { crop, drawCrop } from "./crop";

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
