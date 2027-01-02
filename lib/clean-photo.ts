import sharp from "sharp";
import { photoSize, workoutPhoto } from "./photo-size";

export async function cleanPhoto(bytes: ArrayBuffer, limits = workoutPhoto) {
  const image = sharp(bytes, { limitInputPixels: limits.inputPixels, failOn: "warning" });
  const { width, height } = await image.metadata();
  const size = photoSize(width, height, limits);
  const edge = Math.max(size.width, size.height);
  image.autoOrient().resize(edge, edge, { fit: "inside", withoutEnlargement: true });
  for (let quality = limits.quality; quality >= 20; quality -= 10) {
    const clean = await image.jpeg({ quality }).toBuffer();
    if (clean.length <= limits.bytes) return clean;
  }
}
