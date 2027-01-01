import type { Post, PostPhoto } from "@/lib/domain/posts";

export function newsSince(posts: Post[], previous: Set<string> | null, me: string) {
  const others = posts.filter(post => !post.mine && !post.people.includes(me) && !previous?.has(post.id));
  return previous ? others : others.slice(0, 3);
}

export function canAttach(post: Post, me: string) {
  return post.people.includes(me) && !post.photos.some(photo => photo.by === me);
}

export function latestPersonal(posts: Post[], me: string) {
  return posts.find(post => post.photos.some(photo => photo.by === me))
    ?? posts.find(post => post.people.includes(me));
}

export function initialRead(posts: Post[], previous: Set<string> | null, me: string) {
  if (previous) return previous;
  const fresh = new Set(newsSince(posts, null, me).map(post => post.id));
  return new Set(posts.filter(post => !fresh.has(post.id)).map(post => post.id));
}

export function visibleSlide(photo?: PostPhoto) {
  return !photo?.once || photo.opened;
}

export function storyPosts(posts: Post[], ids: string[]) {
  const current = new Map(posts.map(post => [post.id, post]));
  return ids.flatMap(id => current.get(id) ?? []);
}
