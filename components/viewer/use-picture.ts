import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { photoUrl } from "@/lib/client/workouts";
import { decodeImage, imageLoader, imageWindow } from "./images";
import type { slidesFor } from "./story";

export type Description = { text: string; fallback: boolean; id: string };

export function usePicture(slides: ReturnType<typeof slidesFor>, index: number) {
  const { pictureOf } = useTypes();
  const { members } = useGroup();
  const { t } = useText();
  const frame = useRef<HTMLSpanElement>(null);
  const [load] = useState(() => imageLoader(decodeImage));
  const [previous, current, next] = imageWindow(slides.map(s => s.photo), index).map((id, i) => {
    const slide = slides[index + i - 1];
    if (id) return photoUrl(id);
    if (slide && !slide.photo) return pictureOf(slide.post.type);
  });
  const [caption, setCaption] = useState<Description>();
  const { photo, note, id, post } = slides[index] ?? {};
  const key = post?.id + "/" + id;
  const fallback = !photo;
  const author = members.find(m => m.id === photo?.by);
  const alt = author ? t.post.photo(author.name) : t.post.empty;

  useLayoutEffect(() => {
    const node = frame.current;
    void load([previous, current, next], image => {
      if (!node || !node.isConnected) return;
      if (image) image.alt = alt;
      node.replaceChildren(image ?? t.post.failed);
      flushSync(() => setCaption(image && note ? { text: note, fallback, id: key } : undefined));
    });
  }, [load, previous, current, next, alt, t.post.failed, note, key, fallback]);

  return { frame, caption: photo?.once ? undefined : caption };
}
