import type { MouseEvent } from "react";

function outside({ target, currentTarget, clientX, clientY }: MouseEvent<HTMLElement>) {
  if (target !== currentTarget) return false;
  const { left, right, top, bottom } = currentTarget.getBoundingClientRect();
  return clientX < left || clientX > right || clientY < top || clientY > bottom;
}

const pressed = new WeakSet<HTMLElement>();

export function startPress(event: MouseEvent<HTMLElement>) {
  if (outside(event)) pressed.add(event.currentTarget);
  else pressed.delete(event.currentTarget);
}

export function pressedOutside(event: MouseEvent<HTMLElement>) {
  return pressed.delete(event.currentTarget) && outside(event);
}
