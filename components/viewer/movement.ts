import { motion } from "@/components/ui/motion";
import { dismiss } from "./story";

export type Bounds = Pick<DOMRect, "left" | "top" | "width" | "height">;

export function boundsTransform(from: Bounds, to?: Bounds) {
  if (!to?.width || !to.height || !from.width || !from.height) return;
  const x = to.left - from.left + (to.width - from.width) / 2;
  const y = to.top - from.top + (to.height - from.height) / 2;
  return `translate(${x}px, ${y}px) scale(${to.width / from.width}, ${to.height / from.height})`;
}

export function photoBox(stage: Bounds, image: Pick<HTMLImageElement, "naturalWidth" | "naturalHeight">) {
  if (!image.naturalWidth || !image.naturalHeight || !stage.width || !stage.height) return;
  const scale = Math.min(stage.width / image.naturalWidth, stage.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return {
    left: stage.left + (stage.width - width) / 2,
    top: stage.top + (stage.height - height) / 2,
    width, height,
  };
}

export function tileFrame(photo: Bounds, tile?: Bounds) {
  if (!tile?.width || !tile.height) return { opacity: 0 };
  const scale = Math.max(tile.width / photo.width, tile.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  const x = Math.max(0, (width - tile.width) / 2);
  const y = Math.max(0, (height - tile.height) / 2);
  return {
    transform: boundsTransform(photo, { left: tile.left - x, top: tile.top - y, width, height }),
    clipPath: `inset(${100 * y / height}% ${100 * x / width}% round ${6 / scale}px)`,
  };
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
