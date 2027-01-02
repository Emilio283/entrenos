import { photoSize, workoutPhoto } from "../photo-size";
import { RequestError } from "./workouts";

export type Shrink = (file: Blob, limits?: typeof workoutPhoto) => Promise<Blob>;

export const shrink: Shrink = async (file, limits = workoutPhoto) => {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const size = photoSize(image.naturalWidth, image.naturalHeight, limits);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.76, 0.66, 0.56, 0.46, 0.36, 0.26, 0.16]) {
      const photo = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/jpeg", quality);
      });
      if (photo.size <= limits.bytes) return photo;
    }
    throw new RequestError("too_large");
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError("invalid_photo");
  } finally {
    URL.revokeObjectURL(url);
  }
};
