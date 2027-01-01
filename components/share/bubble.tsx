import Image from "next/image";
import { ArrowLeft, Pin, Plus, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { useText } from "@/components/language";
import type { Draft, Preview } from "./draft";
import { limitLine } from "@/lib/domain/share";
import s from "./whatsapp.module.css";

type Props = {
  group: Preview;
  draft: Draft;
  link: string;
  image?: string;
  update: (changes: Partial<Draft>) => void;
};

export function Bubble({ group, draft, link, image, update }: Props) {
  const copy = useText().t.share;
  const field = useRef<HTMLTextAreaElement>(null);
  const line = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const edited = draft.sentence !== group.sentence;

  useLayoutEffect(() => {
    const input = field.current!;
    function fit() {
      for (const area of [input, line.current]) {
        if (!area) continue;
        area.style.height = "auto";
        area.style.height = area.scrollHeight+"px";
      }
      const compact = list.current;
      if (!compact || group.list.includes("\n")) return;
      compact.style.fontSize = "14px";
      const ratio = compact.clientWidth / compact.scrollWidth;
      if (ratio < 1) compact.style.fontSize = Math.max(10, 14 * ratio)+"px";
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(input.parentElement!);
    return () => observer.disconnect();
  }, [draft.sentence, draft.line, draft.list, group, edited]);

  function restore(part: "photo" | "list") {
    return <button className={s.restore} type="button" onClick={() => update({ [part]: true })}>
      <Plus size={22} strokeWidth={1.75} aria-hidden />{copy[part]}
    </button>;
  }

  return <div className={s.bubble}>
    {group.photo && (draft.photo ? <div className={s.picture}>
      {image && <Image unoptimized fill src={image} alt={copy.mine} />}
      <IconButton icon={X} label={copy.noPhoto} onClick={() => update({ photo: false })} />
    </div> : restore("photo"))}
    <div className={s.row}>
      <textarea ref={field} rows={1} aria-label={copy.message} value={draft.sentence}
        onChange={event => update({ sentence: event.target.value })} />
      {edited && <IconButton icon={ArrowLeft} label={copy.restore} onClick={() => {
        update({ sentence: group.sentence });
        field.current?.focus();
      }} />}
    </div>
    {!group.once && <div className={s.row}>
      <textarea ref={line} rows={1} className={s.line} aria-label={copy.line} placeholder={copy.placeholder} value={draft.line}
        onChange={event => update({ line: limitLine(event.target.value) })} />
      <IconButton label={copy.pin} icon={Pin} aria-pressed={draft.pinned}
        onClick={() => update({ pinned: !draft.pinned })} />
    </div>}
    {draft.list ? <div className={s.ranking}>
      <div ref={list} data-short={!group.list.includes("\n")}>{group.list}</div>
      <IconButton icon={X} label={copy.noList} onClick={() => update({ list: false })} />
    </div> : restore("list")}
    <div className={s.link}>{link}</div>
  </div>;
}
