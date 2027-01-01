import Image from "next/image";
import { useEffect, useRef } from "react";
import { shrink } from "@/lib/client/image";
import type { PostPhoto } from "@/lib/domain/posts";
import { photoUrl, RequestError } from "@/lib/client/workouts";
import { useText } from "@/components/language";

export async function prepare(file: Blob) {
  const photo = await shrink(file);
  if (photo.size > 4 * 1024 * 1024) throw new RequestError("too_large");
  return photo;
}

export function useFailure() {
  const { t } = useText();
  return (error: unknown, image = false) => {
    if (error instanceof RequestError) {
      if (error.code === "too_large") return t.camera.large;
      if (error.code === "wrong_account") return t.camera.wrongAccount;
      if (error.code === "forbidden") return t.camera.access;
      if (error.code === "seen") return t.camera.locked;
      if (error.code === "invalid_photo") return t.camera.invalid;
    }
    return image ? t.camera.invalid : t.saveFailed;
  };
}

export function Photo({ file, photo, url: fallback }: {
  file?: Blob | null; photo?: PostPhoto; url?: string;
}) {
  const { t } = useText();
  const layer = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!file || !layer.current) return;
    const objectUrl = URL.createObjectURL(file);
    layer.current.style.backgroundImage = `url("${objectUrl}")`;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  if (file) return <span ref={layer} aria-hidden style={{
    position: "absolute", inset: 0, backgroundSize: "cover", backgroundPosition: "center",
  }}/>;
  if (photo?.once) return <span>{t.camera.once}</span>;
  const url = photo ? photoUrl(photo.id) : fallback;
  return url ? <Image unoptimized fill src={url} alt="" style={{ objectFit: "cover" }}/> : null;
}
