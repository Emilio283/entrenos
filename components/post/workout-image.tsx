import Image, { type ImageProps } from "next/image";
import { useState, type ReactNode } from "react";
import { useFailedImages } from "../image-retry";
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
  const { failed, fail } = useFailedImages();
  const url = photo && photoUrl(photo);
  const src = url && !failed(url) ? url : fallback;
  if (!src || failed(src)) return children ?? null;
  const loading = loaded !== src;
  return <>
    <Image {...props} unoptimized src={src} alt="" data-loading={indicator === "gallery" ? loading : undefined}
      onLoad={indicator ? () => setLoaded(src) : undefined}
      onError={event => fail(src, event?.currentTarget)} />
    {indicator === true && loading && <Loading key={src} overlay size={26} />}
  </>;
}
