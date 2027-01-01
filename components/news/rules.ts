import { frames } from "@/components/viewer/story";
import { photoUrl } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";

export function firstAvailable(post: Post) {
  return frames(post).find(({ photo }) => !photo?.once || !photo.opened);
}

export function storyPosts(posts: Post[], ids: string[]) {
  const current = new Map(posts.map(post => [post.id, post]));
  return ids.flatMap(id => current.get(id) ?? []);
}

export function editable(posts: Post[], id?: string) {
  return posts.find(post => post.mine && post.id === id);
}

const photoKey = (id: string) => `photo:${id}`;

export function readKey(post: Post, me: string, source?: string) {
  if (!post.mine) return post.id;
  const photo = post.photos.find(p => p.by !== me && !p.once && photoUrl(p.id) === source);
  return photo && photoKey(photo.id);
}

export function newsSince(posts: Post[], previous: Set<string> | null, me?: string) {
  const news: Post[] = [];
  for (const post of posts) {
    if (post.mine) {
      if (!me) continue;
      const photos = post.photos.filter(photo => photo.by !== me && !(photo.once && photo.opened)
        && !previous?.has(photoKey(photo.id)));
      if (photos.length) news.push({ ...post, photos, notes: [] });
    } else if ((!me || !post.people.includes(me)) && !previous?.has(post.id) && firstAvailable(post)) {
      news.push(post);
    }
    if (!previous && news.length === 3) break;
  }
  return news;
}

export function freshPhoto(news: Post | undefined, photo?: PostPhoto) {
  return !!news && (!photo || news.photos.some(item => item.id === photo.id)) && !(photo?.once && photo.opened);
}

export function canAttach(post: Post, me: string) {
  return post.people.includes(me) && !post.photos.some(photo => photo.by === me);
}

export function latestPersonal(posts: Post[], me: string) {
  return posts.find(post => post.photos.some(photo => photo.by === me))
    ?? posts.find(post => post.people.includes(me));
}

export function initialRead(posts: Post[], previous: Set<string> | null, me?: string) {
  if (previous) return previous;
  const fresh = new Set(newsSince(posts, null, me).map(post => post.id));
  return new Set(posts.filter(post => !fresh.has(post.id)).flatMap(post =>
    post.mine ? post.photos.map(photo => photoKey(photo.id)) : [post.id]
  ));
}

export function visibleSlide(photo?: PostPhoto) {
  return !photo?.once || photo.opened;
}

type DisplayImage = EventTarget & Pick<HTMLImageElement, "complete" | "naturalWidth">;

export function markWhenViewed(image: DisplayImage | null, read: () => void) {
  function loaded() {
    if (image?.naturalWidth) read();
  }
  if (image?.complete) loaded();
  else image?.addEventListener("load", loaded, { once: true });
  return () => image?.removeEventListener("load", loaded);
}
