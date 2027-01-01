import { RequestError } from "./workouts";

export type Shrink = (file: Blob, longest?: number) => Promise<Blob>;

export const shrink: Shrink = async (file, longest = 1600) => {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const photo = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/jpeg", 0.86);
    });
    if (photo.size > 4 * 1024 * 1024) throw new RequestError("too_large");
    return photo;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError("invalid_photo");
  } finally {
    URL.revokeObjectURL(url);
  }
};
