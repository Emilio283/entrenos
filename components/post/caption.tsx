import { useLayoutEffect, useRef, useState } from "react";
import { useText } from "@/components/language";
import s from "./caption.module.css";

export function Caption({ text, large, viewer }: { text?: string; large: boolean; viewer?: boolean }) {
  const { t } = useText();
  const field = useRef<HTMLSpanElement>(null);
  const [long, setLong] = useState(false);
  const [expanded, expand] = useState(false);
  useLayoutEffect(() => {
    const node = field.current;
    if (!viewer || !node || expanded) return;
    const observer = new ResizeObserver(() => setLong(node.scrollHeight > node.clientHeight + 1));
    observer.observe(node);
    return () => observer.disconnect();
  }, [text, viewer, expanded, long]);
  if (!text) return null;
  const Tag = viewer && long ? "button" : "span";
  return <Tag className={s.caption} data-large={large} data-viewer={viewer}
    aria-expanded={long ? expanded : undefined} onPointerDown={e => long && e.stopPropagation()}
    onClick={long ? () => expand(!expanded) : undefined}>
    <span ref={field}>{text}</span>
    {long && !expanded && <b>{t.post.more}</b>}
  </Tag>;
}
