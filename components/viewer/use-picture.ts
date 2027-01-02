import { useCallback, useLayoutEffect, useState } from "react";
import { useImageRetry } from "../image-retry";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { photoUrl } from "@/lib/client/workouts";
import { decodeImage, imageLoader, imageWindow } from "./images";
import { displayedIndex, type Cursor, type slidesFor, viewerPeople } from "./story";

type Ready = Cursor & { image: HTMLImageElement | null };

export function usePicture(slides: ReturnType<typeof slidesFor>, target: number) {
  const { nameOf, pictureOf } = useTypes();
  const group = useGroup();
  const { t } = useText();
  const [load] = useState(() => imageLoader(decodeImage));
  const [attempt, retry] = useState(0);
  const [ready, setReady] = useState<Ready>();
  const [previous, current, next] = imageWindow(slides.map(s => s.photo), target).map((id, i) => {
    const slide = slides[target + i - 1];
    if (id) return photoUrl(id);
    if (slide && !slide.photo) return pictureOf(slide.post.type);
  });
  const post = slides[target]?.post.id;
  const photo = slides[target]?.id;

  const failed = !!current && ready?.image === null && ready.post === post && ready.photo === photo;
  useImageRetry(failed, () => {
    setReady(undefined);
    retry(n => n + 1);
  });

  useLayoutEffect(() => {
    let active = true;
    void load([previous, current, next], image => {
      if (active) setReady({ post, photo, image });
    }).then(() => {
      if (active && !current) setReady(undefined);
    });
    return () => { active = false; };
  }, [load, previous, current, next, post, photo, attempt]);

  const index = displayedIndex(slides, target, ready?.image ? ready : undefined);
  const slide = slides[index];
  const author = slide?.photo && viewerPeople(group, [slide.photo.by])[0];
  const alt = author ? t.post.photo(author.name) : slide ? nameOf(slide.post.type) : "";
  const image = ready && slide?.post.id === ready.post && slide.id === ready.photo ? ready.image : undefined;
  const frame = useCallback((node: HTMLSpanElement | null) => {
    if (!node) return;
    image?.setAttribute("alt", alt);
    node.replaceChildren(failed ? t.post.loadFailed : image ?? "");
  }, [image, alt, failed, t.post.loadFailed]);

  return { frame, index, loading: !!current && (index !== target || image === undefined), note: image ? slide.note : undefined };
}
