import { motion, reducedMotion } from "../ui/motion";

type Slot = { y: number; h: number };
export type Move = { id: string; index: number };

export function reorder<T extends { id: string }>(rows: T[], { id, index }: Move) {
  const from = rows.findIndex(row => row.id === id);
  if (id === "otro" || from < 0 || index === from || index < 0 || index >= rows.length - 1) return rows;
  const result = rows.slice();
  result.splice(index, 0, ...result.splice(from, 1));
  return result;
}

export function destination(slots: Slot[], from: number, dy: number) {
  const tolerance = 1;
  const middle = slots[from].y + slots[from].h / 2 + dy;
  let to = from;
  slots.forEach(({ y, h }, i) => {
    if (i > from && middle >= y + h / 2 - tolerance) to = i;
    if (i < from && middle <= y + h / 2 + tolerance) to = Math.min(to, i);
  });
  return to;
}

export function displacement(slots: Slot[], from: number, to: number, i: number) {
  const { y, h } = slots[from];
  if (i === from) return slots[to].y - y + (to > from ? slots[to].h - h : 0);
  if (i > from && i <= to) return -h;
  if (i < from && i >= to) return h;
  return 0;
}

export function edgeSpeed(y: number, height: number) {
  const distance = y < 56 ? y - 56 : Math.max(0, y - height + 56);
  return Math.sign(distance) * Math.min(16, Math.ceil(Math.abs(distance) / 3));
}

export function settle(before: Map<HTMLElement, number>) {
  const timing = motion("adjust");
  if (!timing.duration) return;
  before.forEach((top, row) => {
    const delta = top - row.getBoundingClientRect().top;
    if (delta) row.animate?.([{ transform: "translateY(" + delta + "px)" }, { transform: "none" }], timing);
  });
}

export function position(sortable: boolean[], from: number, to: number) {
  return sortable.filter((_, i) => i !== from).slice(0, to).filter(Boolean).length;
}

export function lift(grip: HTMLButtonElement, announce: (index: number) => void,
  finish: (index: number, before: Map<HTMLElement, number>) => void, pointer?: PointerEvent) {
  const row = grip.parentElement!;
  const list = row.parentElement!;
  const rows = Array.from(list.children).slice(0, -1) as HTMLElement[];
  const from = rows.indexOf(row);
  const sortable = rows.map(item => !("closing" in item.dataset));
  const place = (index: number) => position(sortable, from, index);
  rows.forEach(item => item.getAnimations?.().forEach(animation => animation.cancel()));
  const scrollable = list.scrollHeight > list.clientHeight;
  const top = list.getBoundingClientRect().top;
  const startScroll = list.scrollTop;
  const slots = rows.map(item => ({ y: item.offsetTop, h: item.offsetHeight }));
  const min = slots[0].y - slots[from].y;
  const max = displacement(slots, from, slots.length - 1, from);
  const reduce = reducedMotion();
  let to = from;
  let y = pointer?.clientY ?? 0;
  let frame = 0;
  let active = true;
  grip.focus({ preventScroll: true });
  grip.setAttribute("aria-pressed", "true");
  row.dataset.lifted = "";
  list.dataset.sorting = "";
  announce(place(from));

  function show(index: number, dy?: number) {
    if (index !== to) announce(place(index));
    to = index;
    rows.forEach((item, i) => {
      const shift = i === from && !reduce && dy !== undefined ? dy : displacement(slots, from, to, i);
      item.style.transform = "translateY(" + shift + "px)";
    });
  }

  function offset() {
    const scrolled = scrollable ? list.scrollTop - startScroll : 0;
    return y - pointer!.clientY + top - list.getBoundingClientRect().top + scrolled;
  }

  function follow() {
    const dy = offset();
    show(destination(slots, from, dy), Math.max(min, Math.min(max, dy)));
  }

  function scroll() {
    const height = window.visualViewport?.height ?? innerHeight;
    const bounds = scrollable && list.getBoundingClientRect();
    const start = bounds ? Math.max(0, bounds.top) : 0;
    const bottom = bounds ? Math.min(height, bounds.bottom) : height;
    const speed = edgeSpeed(y - start, bottom - start);
    if (speed) {
      const dy = offset();
      const step = speed > 0 ? Math.min(speed, max - dy) : Math.max(speed, min - dy);
      if (step * speed > 0) {
        (scrollable ? list : window).scrollBy(0, step);
        follow();
      }
    }
    frame = requestAnimationFrame(scroll);
  }

  function move(event: PointerEvent) {
    if (pointer?.pointerId !== event.pointerId) return;
    y = event.clientY;
    follow();
  }

  function release(event: PointerEvent) {
    if (pointer?.pointerId !== event.pointerId) return;
    if (event.type === "pointerup") move(event);
    end(event.type === "pointerup");
  }

  function key(event: KeyboardEvent) {
    if (event.key === "Tab") return end(false);
    if (!["Escape", " ", "Enter", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") return end(false);
    if (pointer) return;
    if (event.key === " " || event.key === "Enter") {
      if (!event.repeat) end(true);
      return;
    }
    show(Math.max(0, Math.min(rows.length - 1, to + (event.key === "ArrowUp" ? -1 : 1))));
    grip.scrollIntoView({ block: "nearest" });
  }

  function cancel() { end(false); }
  function end(commit: boolean) {
    if (!active) return;
    active = false;
    cancelAnimationFrame(frame);
    window.removeEventListener("blur", cancel);
    window.removeEventListener("keydown", key, true);
    grip.removeEventListener("blur", cancel);
    grip.removeEventListener("pointermove", move);
    for (const name of releases) grip.removeEventListener(name, release);
    if (pointer && grip.hasPointerCapture(pointer.pointerId)) grip.releasePointerCapture(pointer.pointerId);
    const before = new Map(rows.map(item => [item, item.getBoundingClientRect().top]));
    delete list.dataset.sorting;
    delete row.dataset.lifted;
    grip.setAttribute("aria-pressed", "false");
    rows.forEach(item => { item.style.transform = ""; });
    finish(place(commit ? to : from), before);
  }

  const releases = ["pointerup", "pointercancel", "lostpointercapture"] as const;
  window.addEventListener("blur", cancel);
  window.addEventListener("keydown", key, true);
  if (!pointer) grip.addEventListener("blur", cancel);
  if (pointer) {
    grip.setPointerCapture(pointer.pointerId);
    grip.addEventListener("pointermove", move);
    for (const name of releases) grip.addEventListener(name, release);
    frame = requestAnimationFrame(scroll);
  }
  return cancel;
}
