import { useEffectEvent, useLayoutEffect, type RefObject } from "react";
import { useOverlayBack } from "./track-back";

type Dismiss = () => boolean | void;
let current: Dismiss | undefined;

export function claim(dismiss: Dismiss) {
  if (current?.() === false) return;
  current = dismiss;
  return () => {
    if (current === dismiss) current = undefined;
  };
}

export async function submitOnce(lock: { current: boolean }, action: () => unknown) {
  if (lock.current) return false;
  lock.current = true;
  try {
    return (await action()) !== false;
  } catch {
    return false;
  } finally {
    lock.current = false;
  }
}

export function useDisclosure(
  open: boolean,
  panel: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLElement | null> | undefined,
  onClose: Dismiss,
  outsideEvent: "click" | "pointerdown" | false = "click",
) {
  const dismiss = useEffectEvent(onClose);
  useOverlayBack(onClose, open);
  useLayoutEffect(() => {
    if (!open) return;
    const node = panel.current!;
    const restore = () => trigger?.current?.focus({ preventScroll: true });
    const release = claim(() => dismiss());
    if (!release) {
      dismiss();
      return;
    }
    function outside(event: MouseEvent) {
      const path = event.composedPath();
      if (!path.includes(node) && !(trigger?.current && path.includes(trigger.current))) dismiss();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
    if (outsideEvent) document.addEventListener(outsideEvent, outside, { capture: true });
    document.addEventListener("keydown", escape, { capture: true });
    return () => {
      release();
      if (outsideEvent) document.removeEventListener(outsideEvent, outside, { capture: true });
      document.removeEventListener("keydown", escape, { capture: true });
      queueMicrotask(() => {
        if (!current && (document.activeElement === document.body || node.contains(document.activeElement))) {
          restore();
        }
      });
    };
  }, [open, panel, trigger, outsideEvent]);
}
