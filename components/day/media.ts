import type { Post, PostPhoto } from "@/lib/domain/posts";
import { canAttach } from "@/components/news/rules";

export function caption(post: Post, photo?: PostPhoto) {
  if (photo?.once) return;
  const note = photo ? post.notes.find(item => item.by === photo.by) : post.notes[0];
  return note?.text.trim() || undefined;
}

export function spent(post: Post, me: string) {
  return post.photos.length > 0 && !canAttach(post, me)
    && post.photos.every(photo => photo.once && photo.opened);
}
