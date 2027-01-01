"use client";

import { X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useText } from "@/components/language";
import { followAnchor } from "./position";
import { IconButton } from "./icon-button";
import { useOverlayBack } from "./track-back";
import styles from "./overlay.module.css";

type Props = {
  active?: boolean;
  kind: "bottom" | "panel" | "full" | "menu";
  title: string;
  onClose: () => void;
  children: ReactNode;
  anchor?: RefObject<HTMLButtonElement | null>;
};

export function closeDialog(dialog: Pick<HTMLDialogElement, "close">, anchor?: Pick<HTMLElement, "focus" | "isConnected"> | null) {
  dialog.close();
  if (anchor?.isConnected) anchor.focus({ preventScroll: true });
}

export function Overlay({ active = true, kind, title, onClose, children, anchor }: Props) {
  const { t } = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  useOverlayBack(onClose, active);

  useLayoutEffect(() => {
    if (!active) return;
    const node = dialog.current!;
    const trigger = anchor?.current;
    const button = trigger ?? document.activeElement;
    node.showModal();
    if (kind === "menu") node.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const stop = (kind === "menu" || kind === "panel") && button && button !== document.body
      ? followAnchor(node, button, kind) : undefined;
    return () => {
      stop?.();
      closeDialog(node, trigger);
    };
  }, [active, anchor, kind]);

  return (
    <dialog ref={dialog} aria-label={title} data-kind={kind} className={styles.dialog}
      onCancel={event => {
        event.stopPropagation();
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
      {active && kind !== "menu" && (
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
      {active && children}
    </dialog>
  );
}
