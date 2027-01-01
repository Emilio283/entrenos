import type { Post, PostPhoto } from "@/lib/domain/posts";

type StoryPost = Post & { notes?: { by: string; text: string }[] };
type Slide = { post: Post; photo?: PostPhoto; id?: string; note?: string };

export function frames(post: StoryPost): Slide[] {
  const notes = new Map(post.notes?.map(note => [note.by, note.text]));
  const slides: Slide[] = post.photos.map(photo => {
    const note = notes.get(photo.by);
    notes.delete(photo.by);
    return { post, photo, id: photo.id, note: photo.once ? undefined : note };
  });
  for (const [by, note] of notes) slides.push({ post, note, id: `note:${by}` });
  return slides.length ? slides : [{ post }];
}

export function slidesFor(posts: StoryPost[]) {
  return posts.flatMap(frames);
}

export type Cursor = { post: string; photo?: string; opening?: boolean };

export function navigate(current: Cursor | null, origin: Cursor, next: Cursor | null) {
  return current === origin && !current.opening ? next : current;
}

export function locate(slides: Slide[], start: Cursor) {
  const first = slides.findIndex(s => s.post.id === start.post);
  if (!start.photo || first < 0) return first;
  return Math.max(first, slides.findIndex(s => s.post.id === start.post && s.id === start.photo));
}

export function access(photo: PostPhoto, me: string, consumed: boolean) {
  if (!photo.once) return "public";
  return photo.by !== me && (photo.opened || consumed) ? "seen" : "cover";
}

export function dismiss(dx: number, dy: number, ms: number) {
  return dy > Math.abs(dx) && (dy >= 100 || (dy >= 32 && dy > ms * 0.6));
}
