"use client";

import { X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useText } from "@/components/language";
import { position } from "./position";
import { Button } from "./button";
import { IconButton } from "./icon-button";
import { LeaveContext, pendingWork } from "./leave";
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
  const [question, ask] = useState<{ run: () => void }>();
  const stay = useRef<HTMLButtonElement>(null);

  function leave(run: () => void) {
    if (question) return ask(undefined);
    const work = pendingWork(dialog.current!);
    if (work === "unsaved") ask({ run });
    else if (!work) run();
  }
  const close = () => leave(onClose);
  useOverlayBack(close);

  useLayoutEffect(() => {
    if (!question) return;
    const previous = document.activeElement;
    stay.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [question]);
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
        close();
      }}
      onPointerDown={startPress}
      onClick={event => {
        event.stopPropagation();
        if (pressedOutside(event)) close();
      }}>
      {question ? (
        <section className={styles.header} role="alertdialog" aria-label={t.ui.unsaved}>
          <strong className={styles.question}>{t.ui.unsaved}</strong>
          <Button ref={stay} kind="quiet" onClick={() => ask(undefined)}>{t.ui.stay}</Button>
          <Button kind="quiet" className={styles.discard} onClick={question.run}>{t.ui.discard}</Button>
        </section>
      ) : kind !== "menu" && (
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
              if (start.current === null || event.clientY - start.current < 64) return;
              start.current = null;
              close();
              if (pendingWork(dialog.current!)) dialog.current!.style.translate = "";
            }}
          />
          <IconButton className={styles.close} label={t.ui.close} icon={X} onClick={close} />
        </div>
      )}
      <div className={styles.body} inert={!!question}>
        <LeaveContext value={leave}>{children}</LeaveContext>
      </div>
    </dialog>
  );
}
