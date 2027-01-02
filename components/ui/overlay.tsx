"use client";

import { X } from "lucide-react";
import { flushSync } from "react-dom";
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useText } from "@/components/language";
import { closeDialog } from "./close-dialog";
import { motion } from "./motion";
import { followAnchor } from "./position";
import { IconButton } from "./icon-button";
import { pressedOutside, startPress } from "./press-outside";
import { isDesktop } from "@/components/group/phone-only";
import { LeaveContext, useLeaveGuard } from "./leave";
import leaveStyles from "./leave.module.css";
import { useOverlayBack } from "./track-back";
import { useKeyboard } from "./use-keyboard";
import styles from "./overlay.module.css";

type Props = {
  active?: boolean;
  onExited?: () => void;
  kind: "bottom" | "panel" | "full" | "menu";
  title: string;
  heading?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  align?: "start";
  anchor?: RefObject<HTMLButtonElement | null>;
};

export { closeDialog };

export function finishExit(node: HTMLDialogElement, clear: () => void) {
  const { duration } = motion("surface");
  const exit = duration && node.getAnimations().find(animation =>
    "transitionProperty" in animation && animation.transitionProperty === "transform");
  if (!exit) {
    clear();
    return;
  }
  let pending = true;
  const cancel = () => {
    pending = false;
    clearTimeout(timer);
  };
  function finish() {
    if (!pending) return;
    cancel();
    flushSync(clear);
  }
  const timer = setTimeout(finish, duration);
  exit.finished.then(finish, finish);
  return cancel;
}

function block(event: React.SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function Overlay({ active = true, onExited, kind, title, heading, onClose, children, anchor, align }: Props) {
  const { t } = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  const { leave, focus, prompt } = useLeaveGuard(dialog);
  const close = () => leave(onClose);
  useOverlayBack(close, active);
  useKeyboard(dialog);

  useLayoutEffect(() => {
    const node = dialog.current!;
    if (!active) return onExited && finishExit(node, onExited);
    const trigger = anchor?.current;
    const button = trigger ?? document.activeElement;
    node.showModal();
    if (kind === "menu") node.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    else if (isDesktop()) node.querySelector<HTMLElement>("[data-write-first]")?.focus();
    const stop = (kind === "menu" || kind === "panel") && button && button !== document.body
      ? followAnchor(node, button, kind, align) : undefined;
    return () => {
      stop?.();
      closeDialog(node, trigger);
    };
  }, [active, anchor, align, kind, onExited]);

  return (
    <dialog ref={dialog} inert={!active} aria-label={prompt ? t.ui.unsaved : title}
      data-align={align} data-kind={prompt ? "question" : kind} className={prompt ? leaveStyles.question : styles.dialog}
      onFocusCapture={focus}
      onSubmitCapture={active ? undefined : block}
      onClickCapture={active ? undefined : block}
      onCancel={event => {
        event.stopPropagation();
        // Closing a file window without a choice sends its own cancel up to here.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        close();
      }}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) close();
      }}
      // Browsers close a dialog by themselves on a repeated cancel, whatever onCancel says.
      onClose={({ currentTarget: node }) => { if (active && dialog.current === node && node.isConnected && !node.open) node.showModal(); }}
      onPointerDown={startPress}
      onClick={event => {
        event.stopPropagation();
        if (pressedOutside(event)) close();
      }}>
      {!prompt && kind !== "menu" && (
        <div className={styles.header}>
          {heading}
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
              if (start.current !== null && event.clientY - start.current >= 64) {
                start.current = null;
                dialog.current!.style.translate = "";
                close();
              }
            }}
          />
          <IconButton className={styles.close} label={t.ui.close} icon={X} onClick={close} />
        </div>
      )}
      <div className={styles.body} style={prompt ? { display: "none" } : undefined} inert={!!prompt}>
        <LeaveContext value={leave}>{children}</LeaveContext>
      </div>
      {prompt}
    </dialog>
  );
}
