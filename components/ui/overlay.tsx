"use client";

import { X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useText } from "@/components/language";
import { position } from "./position";
import { IconButton } from "./icon-button";
import { pressedOutside, startPress } from "./press-outside";
import { useOverlayBack } from "./track-back";
import { useKeyboard } from "./use-keyboard";
import styles from "./overlay.module.css";

type Props = {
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

export function Overlay({ kind, title, onClose, children, anchor }: Props) {
  const { t } = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  useOverlayBack(onClose);
  useKeyboard(dialog);

  useLayoutEffect(() => {
    const node = dialog.current!;
    const trigger = anchor?.current;
    const button = trigger ?? document.activeElement;
    node.showModal();
    if (kind === "menu") node.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    function align() {
      if (kind !== "menu" && kind !== "panel") return;
      const rect = button !== document.body && button?.getBoundingClientRect();
      if (!rect) return;
      const { left, top } = position(kind, rect, node.offsetWidth, node.offsetHeight, innerWidth, innerHeight);
      node.style.setProperty("--left", left + "px");
      node.style.setProperty("--top", top + "px");
    }
    align();
    const observer = new ResizeObserver(align);
    observer.observe(node);
    window.addEventListener("resize", align);

    return () => {
      window.removeEventListener("resize", align);
      observer.disconnect();
      closeDialog(node, trigger);
    };
  }, [anchor, kind]);

  return (
    <dialog ref={dialog} aria-label={title} data-kind={kind} className={styles.dialog}
      onCancel={event => {
        event.stopPropagation();
        event.preventDefault();
        onClose();
      }}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.preventDefault();
        onClose();
      }}
      // Browsers close a dialog by themselves on a repeated cancel, whatever onCancel says.
      onClose={({ currentTarget: node }) => { if (node.isConnected && !node.open) node.showModal(); }}
      onPointerDown={startPress}
      onClick={event => {
        event.stopPropagation();
        if (pressedOutside(event)) onClose();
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
          <IconButton className={styles.close} label={t.ui.close} icon={X} onClick={onClose} />
        </div>
      )}
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}
