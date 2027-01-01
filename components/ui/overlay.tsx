"use client";

import { X } from "lucide-react";
import { useEffectEvent, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useText } from "@/components/language";
import { IconButton } from "./icon-button";
import styles from "./overlay.module.css";

import { trackBack } from "./track-back";

type Props = {
  kind: "bottom" | "panel" | "full" | "menu";
  title: string;
  onClose: () => void;
  children: ReactNode;
  anchor?: RefObject<HTMLButtonElement | null>;
};

export function Overlay({ kind, title, onClose, children, anchor }: Props) {
  const { t } = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  const dismiss = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const node = dialog.current!;
    const button = anchor?.current ?? document.activeElement;
    node.showModal();
    function position() {
      if (kind !== "menu" && kind !== "panel") return;
      const rect = button?.getBoundingClientRect();
      if (!rect) return;
      const left = Math.min(innerWidth - node.offsetWidth - 8, rect.right - node.offsetWidth);
      const top = rect.bottom + 8;
      node.style.setProperty("--left", Math.max(8, left) + "px");
      node.style.setProperty("--top", Math.max(8, top + node.offsetHeight > innerHeight - 8
        ? rect.top - node.offsetHeight - 8 : top) + "px");
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(node);
    window.addEventListener("resize", position);

    const release = trackBack(() => dismiss());
    return () => {
      release();
      window.removeEventListener("resize", position);
      observer.disconnect();
      node.close();
    };
  }, [anchor, kind]);

  return (
    <dialog ref={dialog} aria-label={title} data-kind={kind} className={styles.dialog}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        event.stopPropagation();
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) onClose();
      }}>
      {kind !== "menu" && (
        <div className={styles.header}>
          <div className={styles.drag}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              start.current = event.clientY;
            }}
            onPointerMove={event => {
              if (start.current === null || !event.isPrimary) return;
              dialog.current!.style.translate = "0 " + Math.max(0, event.clientY - start.current) + "px";
            }}
            onLostPointerCapture={() => {
              dialog.current!.style.translate = "";
              start.current = null;
            }}
            onPointerUp={event => {
              if (start.current !== null && event.clientY - start.current >= 64) onClose();
            }}
          />
          <IconButton label={t.ui.close} icon={X} onClick={onClose} />
        </div>
      )}
      {children}
    </dialog>
  );
}
