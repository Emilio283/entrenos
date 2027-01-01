import { useLayoutEffect, useRef, useState } from "react";
import { useText } from "@/components/language";
import { description, remaining } from "./description";
import s from "./writing.module.css";

export function Writing({ value = "", change, disabled }: {
  value?: string; change: (text: string) => void; disabled?: boolean;
}) {
  const { t, locale } = useText();
  const field = useRef<HTMLTextAreaElement>(null);
  const [composition, compose] = useState<string>();
  const left = remaining(value);
  const text = composition ?? value;

  useLayoutEffect(() => {
    const input = field.current!;
    const row = input.parentElement!;
    const parent = row.parentElement!;
    function fit() {
      input.style.height = "auto";
      const height = input.scrollHeight;
      input.style.height = height + "px";
      parent.style.setProperty("--growth", Math.max(0, height - 44) + "px");
      if (document.activeElement === input) input.scrollIntoView({ block: "nearest" });
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(row);
    return () => {
      observer.disconnect();
      parent.style.removeProperty("--growth");
    };
  }, [text]);

  function write(input: HTMLTextAreaElement, composing = false) {
    const next = description(input.value);
    if (composing) compose(input.value);
    else if (next !== input.value) {
      const caret = input.selectionStart;
      input.value = next;
      input.setSelectionRange(caret, caret);
    }
    change(next);
  }

  return <div className={s.row}>
    <textarea className={s.field} ref={field} rows={1} disabled={disabled} aria-label={t.post.write} placeholder={t.post.write}
      value={text} onCompositionStart={() => compose(value)}
      onCompositionEnd={e => { compose(undefined); write(e.currentTarget); }}
      onChange={e => write(e.currentTarget, composition !== undefined)} />
    <small aria-live="polite">{left?.toLocaleString(locale)}</small>
  </div>;
}
