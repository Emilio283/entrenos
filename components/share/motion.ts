import { useRef, type PointerEvent } from "react";
import { reducedMotion } from "@/components/ui/motion";

export function axis(x: number, y: number) {
  if (Math.max(Math.abs(x), Math.abs(y)) < 9) return;
  return Math.abs(y) * 1.25 > Math.abs(x) ? "vertical" : "horizontal";
}

export function distance(x: number, reduced = reducedMotion()) {
  return reduced ? 0 : x < 0 ? x * .16 : x;
}

export function complete(x: number, width: number) {
  return x > Math.min(96, width * .27);
}

type Swipe = PointerEvent<HTMLDivElement>;

export function resetSwipe(node: HTMLElement) {
  delete node.dataset.returning;
  delete node.dataset.dragging;
  node.style.removeProperty("--drag");
}

export function settle(node: HTMLElement, leaving: boolean) {
  delete node.dataset.dragging;
  if (leaving) return;
  node.dataset.returning = "";
  node.style.removeProperty("--drag");
}

export function useSwipe(back: () => void, expanded: boolean) {
  const drag = useRef<{ id: number; x: number; y: number; locked: boolean } | null>(null);

  function start(e: Swipe) {
    if (!e.isPrimary || e.button || e.clientX < 24 || e.clientX > innerWidth - 24 ||
      (e.target as Element).closest("button,input,textarea,select")) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, locked: false };
  }

  function move(e: Swipe) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const node = e.currentTarget;
    const x = e.clientX - d.x;
    if (!d.locked) {
      const direction = axis(x, e.clientY - d.y);
      if (!direction) return;
      if (direction === "vertical") {
        drag.current = null;
        return;
      }
      d.locked = true;
      node.setPointerCapture(d.id);
      delete node.dataset.returning;
      node.dataset.dragging = "";
    }
    node.style.setProperty("--drag", distance(x) + "px");
  }

  function end(e: Swipe) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || (e.type === "lostpointercapture" && e.target !== e.currentTarget)) return;
    drag.current = null;
    if (!d.locked) return;
    const node = e.currentTarget;
    const completed = e.type === "pointerup" && complete(e.clientX - d.x, node.clientWidth);
    settle(node, completed && !expanded);
    if (completed) back();
  }

  return { onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end };
}
