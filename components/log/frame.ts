import type { Post } from "@/lib/domain/posts";
import { motion } from "@/components/ui/motion";

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;
type Entry = Pick<Post, "id" | "date" | "people">;

export function framePhoto(node: HTMLElement, start?: Box, options: KeyframeAnimationOptions = motion("hinge")) {
  if (!start || !options.duration || !node.animate) return;
  const end = node.getBoundingClientRect();
  if (!end.width || !end.height) return;
  const scale = Math.max(start.width / end.width, start.height / end.height);
  const dx = start.left - end.left + (start.width - end.width) / 2;
  const dy = start.top - end.top + (start.height - end.height) / 2;
  return node.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: "none" }], options);
}

export function previousCount(posts: Entry[], saved: Entry, me: string, editing: boolean) {
  if (editing || !saved.people.includes(me)) return;
  const counted = posts.filter(p => p.date.startsWith(saved.date.slice(0, 4)) && p.people.includes(me));
  if (!counted.some(p => p.id === saved.id)) return counted.length;
}

export const frames = new WeakMap<Post, { offset?: number; previous?: number }>();
