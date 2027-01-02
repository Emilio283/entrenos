import { useEffectEvent, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDisclosure } from "@/components/ui/disclosure";
import { commentOffset, glide } from "./comments";
import styles from "./responses.module.css";

export type Layer = {
  kind?: "people" | "reactions"; top: number; closing?: boolean; button?: HTMLElement;
  toggle: (kind: "people" | "reactions", button: HTMLElement) => void;
  dismiss: () => void;
  close: (restore?: boolean) => void;
};

export function ColumnList({ id, layer, column, children }: {
  id?: string; layer: Layer; column: HTMLDivElement; children: ReactNode;
}) {
  const { top, closing, dismiss } = layer;
  const trigger = useRef(layer.button ?? null);
  const list = useRef<HTMLDivElement>(null);
  const finish = useEffectEvent(() => layer.close());
  useDisclosure(!closing, list, trigger, dismiss, false);
  useLayoutEffect(() => {
    if (closing) {
      if (list.current!.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
      if (column.querySelector("[data-thread]:not([data-list])")) return finish();
      return glide(column, top, () => finish());
    }
    const second = list.current!.querySelectorAll(`.${styles.person}`)[1];
    return glide(column, column.scrollTop + commentOffset(column.getBoundingClientRect(),
      list.current!.getBoundingClientRect(), second?.getBoundingClientRect()));
  }, [closing, column, top]);
  return createPortal(<div id={id} ref={list} className={styles.columnList} data-thread="" data-list=""
    onFocus={({ target }) => {
      if (target instanceof HTMLInputElement) column.dispatchEvent(new CustomEvent("commentfocus", { detail: target }));
    }}>
    {children}
  </div>, column);
}
