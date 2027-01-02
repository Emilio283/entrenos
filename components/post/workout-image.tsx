import Image, { type ImageProps } from "next/image";
import { useState, type ReactNode } from "react";
import { photoUrl } from "@/lib/client/workouts";

type Props = Pick<ImageProps, "width" | "height" | "fill" | "style"> & {
  photo?: string;
  fallback?: string;
  children?: ReactNode;
};

export function WorkoutImage({ photo, fallback, children, ...props }: Props) {
  const [failed, setFailed] = useState<string[]>([]);
  const url = photo && photoUrl(photo);
  const src = url && !failed.includes(url) ? url : fallback;
  if (!src || failed.includes(src)) return children ?? null;
  return <Image {...props} unoptimized src={src} alt="" onError={() => setFailed(old => [...old, src])} />;
}
