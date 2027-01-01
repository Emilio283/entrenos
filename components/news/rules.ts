import type { Post } from "@/lib/domain/posts";

export function newsSince(posts: Post[], previous: Set<string> | null) {
  const others = posts.filter(post => !post.mine && !previous?.has(post.id));
  return previous ? others : others.slice(0, 3);
}

export function canAttach(post: Post, me: string) {
  return post.people.includes(me) && !post.photos.some(photo => photo.by === me);
}

export function latestPersonal(posts: Post[], me: string) {
  return posts.find(post => post.photos.some(photo => photo.by === me))
    ?? posts.find(post => post.people.includes(me));
}
