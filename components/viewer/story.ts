import type { Post, PostPhoto } from "@/lib/domain/posts";

type Slide = { post: Post; photo?: PostPhoto };

export function slidesFor(posts: Post[]) {
  return posts.flatMap<Slide>(post =>
    post.photos.length ? post.photos.map(photo => ({ post, photo })) : [{ post }]
  );
}

export function locate(slides: Slide[], start: { post: string; photo?: string }) {
  const first = slides.findIndex(s => s.post.id === start.post);
  if (!start.photo || first < 0) return first;
  return Math.max(first, slides.findIndex(s => s.post.id === start.post && s.photo?.id === start.photo));
}

export function access(photo: PostPhoto, me: string, consumed: boolean) {
  if (!photo.once) return "public";
  return photo.by !== me && (photo.opened || consumed) ? "seen" : "cover";
}

export function dismiss(dx: number, dy: number, ms: number) {
  return dy > Math.abs(dx) && (dy >= 100 || (dy >= 32 && dy > ms * 0.6));
}
