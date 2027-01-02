import Image, { type ImageProps } from "next/image";
import { useState, type ReactNode } from "react";
import { Loading } from "@/components/ui/loading";
import { photoUrl } from "@/lib/client/workouts";

type Props = Pick<ImageProps, "width" | "height" | "fill" | "style"> & {
  indicator?: boolean | "gallery";
  photo?: string;
  fallback?: string;
  children?: ReactNode;
};

export function WorkoutImage({ indicator, photo, fallback, children, ...props }: Props) {
  const [loaded, setLoaded] = useState<string>();
  const [failed, setFailed] = useState<string[]>([]);
  const url = photo && photoUrl(photo);
  const src = url && !failed.includes(url) ? url : fallback;
  if (!src || failed.includes(src)) return children ?? null;
  const loading = loaded !== src;
  return <>
    <Image {...props} unoptimized src={src} alt="" data-loading={indicator === "gallery" ? loading : undefined}
      onLoad={indicator ? () => setLoaded(src) : undefined}
      onError={() => setFailed(old => [...old, src])} />
    {indicator === true && loading && <Loading key={src} overlay size={26} />}
  </>;
}
