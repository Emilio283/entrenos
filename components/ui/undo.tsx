"use client";

import { Undo2 } from "lucide-react";
import { Fragment, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { useText } from "@/components/language";
import { IconButton } from "./icon-button";
import styles from "./undo.module.css";

export type Revert = () => unknown;
type Gone = { id: string; index: number; text: string; undo: Revert; height?: number; back?: boolean };
type Row<T> = { item: T; gone?: undefined } | { gone: Gone };

export function place<T>(items: T[], gone: Gone[], id: (item: T) => string): Row<T>[] {
  const present = new Set(items.map(id));
  const away = gone.filter(row => !row.back || !present.has(row.id));
  const rows: Row<T>[] = items.filter(item => !away.some(row => row.id === id(item))).map(item => ({ item }));
  for (const row of away.toSorted((a, b) => a.index - b.index)) rows.splice(row.index, 0, { gone: row });
  return rows;
}

export function forget(gone: Gone[], id: string) {
  const row = gone.find(item => item.id === id);
  return gone.filter(item => item !== row)
    .map(item => row && !row.back && item.index > row.index ? { ...item, index: item.index - 1 } : item);
}

export function useGone<T>(items: T[], id: (item: T) => string) {
  const [gone, setGone] = useState<Gone[]>([]);
  const rows = place(items, gone, id);
  function remove(item: T, row: Pick<Gone, "text" | "undo" | "height">) {
    const key = id(item);
    const index = rows.findIndex(other => !other.gone && id(other.item) === key);
    setGone(previous => [...previous.filter(other => other.id !== key), { ...row, id: key, index: Math.max(0, index) }]);
  }
  const has = (item: T) => gone.some(row => row.id === id(item) && !row.back);
  function render(children: (item: T, index: number) => ReactNode, className?: string) {
    return rows.map(({ gone: row, ...rest }) => row
      ? <Undo key={"undo:" + row.id} text={row.text} height={row.height} className={className}
        undo={async () => {
          await row.undo();
          setGone(previous => previous.map(item => item.id === row.id ? { ...item, back: true } : item));
        }}
        close={() => setGone(previous => forget(previous, row.id))} />
      : "item" in rest && <Fragment key={id(rest.item)}>{children(rest.item, items.indexOf(rest.item))}</Fragment>);
  }
  const names = (label: (item: T) => string) => rows.map(row => row.gone ? undefined : label(row.item));
  return { remove, render, has, names };
}

type Props = { text?: string; undo: Revert; close: () => void; onFailureChange?: (failed: boolean) => void; height?: number; className?: string };

export function Undo({ text, undo, close, onFailureChange, height, className = "" }: Props) {
  const { t: { ui: t } } = useText();
  const [state, set] = useState<"ready" | "busy" | "done" | "failed" | "closing">("ready");
  const [held, hold] = useState(false);
  const button = useRef<HTMLDivElement>(null);
  const end = useEffectEvent(() => {
    onFailureChange?.(false);
    close();
  });
  const closing = state === "closing";

  useEffect(() => button.current?.querySelector("button")?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (state === "busy" || (held && !closing)) return;
    const timer = setTimeout(() => closing ? end() : set("closing"), closing ? 280 : 8000);
    return () => clearTimeout(timer);
  }, [held, state, closing]);

  async function run() {
    onFailureChange?.(false);
    set("busy");
    try {
      await undo();
      set("done");
    } catch {
      onFailureChange?.(true);
      set("failed");
    }
  }

  const message = state === "failed" && !onFailureChange ? t.failed : text;
  return <div ref={button} className={styles.undo} data-closing={closing} data-failed={state === "failed"} role="status"
    onPointerEnter={event => { if (event.pointerType === "mouse") hold(true); }} onPointerLeave={() => hold(false)}
    onFocus={event => hold(event.target.matches(":focus-visible"))} onBlur={() => hold(false)}>
    <div className={className} style={{ minHeight: height }}>
      {message && <span>{message}</span>}
      <IconButton icon={Undo2} label={t.undo} title={t.undo} disabled={state === "busy" || state === "done"} onClick={run} />
    </div>
  </div>;
}
