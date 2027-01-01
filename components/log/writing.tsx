import { useLayoutEffect, useRef } from "react";
import { useText } from "@/components/language";
import s from "./log.module.css";

const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function Writing({ value = "", change, disabled }: {
  value?: string; change: (text: string) => void; disabled?: boolean;
}) {
  const { t, locale } = useText();
  const field = useRef<HTMLTextAreaElement>(null);
  const left = 250 - Array.from(segments.segment(value)).length;
  useLayoutEffect(() => {
    const input = field.current!;
    const parent = input.parentElement!.parentElement!;
    function fit() {
      input.style.height = "auto";
      input.style.height = input.scrollHeight + "px";
      parent.style.setProperty("--growth", Math.max(0, input.scrollHeight - 44) + "px");
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(input.parentElement!);
    return () => {
      observer.disconnect();
      parent.style.removeProperty("--growth");
    };
  }, [value]);

  function write(text: string) {
    const lines = text.split(/\r\n?|[\n\u2028\u2029]/);
    if (lines.length > 4) lines.push(lines.splice(3).join(" "));
    const parts = [];
    for (const { segment } of segments.segment(lines.join("\n"))) {
      parts.push(segment);
      if (parts.length === 250) break;
    }
    change(parts.join(""));
  }

  return <div className={s.write}>
    <textarea ref={field} rows={1} disabled={disabled} aria-label={t.post.write} placeholder={t.post.write}
      value={value} onChange={e => write(e.target.value)} />
    {left <= 30 && <small aria-live="polite">{left.toLocaleString(locale)}</small>}
  </div>;
}
