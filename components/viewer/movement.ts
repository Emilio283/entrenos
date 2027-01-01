import { motion } from "@/components/ui/motion";
import { dismiss } from "./story";

type Bounds = Pick<DOMRect, "left" | "top" | "width" | "height">;

export function boundsTransform(from: Bounds, to?: Bounds) {
  if (!to?.width || !to.height || !from.width || !from.height) return;
  const x = to.left - from.left + (to.width - from.width) / 2;
  const y = to.top - from.top + (to.height - from.height) / 2;
  return `translate(${x}px, ${y}px) scale(${to.width / from.width}, ${to.height / from.height})`;
}

export function insideEdges(x: number, width: number) {
  return x >= 24 && x <= width - 24;
}

export function dragOffset(x: number, y: number) {
  if (Math.max(Math.abs(x), Math.abs(y)) < 7) return;
  return Math.abs(x) > Math.abs(y) ? `translateX(${x}px)` : `translateY(${Math.max(0, y)}px)`;
}

export function gesture(x: number, y: number, ms: number) {
  if (dismiss(x, y, ms)) return "close";
  if (Math.abs(x) > Math.max(45, Math.abs(y))) return x < 0 ? 1 : -1;
  return 0;
}

export function nextIndex(index: number, step: number, length: number, locked: boolean) {
  if (locked || length < 2) return index;
  return (index + step + length) % length;
}

export function returnPhoto(once: boolean, src: string) {
  return !once && !!src && !src.startsWith("blob:");
}

type Target = { animate?: Element["animate"]; getAnimations?: () => Pick<Animation, "cancel">[] };

export function play(node: Target, frames: Keyframe[], speed: "surface" | "hinge" | "adjust") {
  node.getAnimations?.().forEach(animation => animation.cancel());
  if (!node.animate) return;
  const timing = motion(speed);
  if (timing.duration) return node.animate(frames, timing);
}
