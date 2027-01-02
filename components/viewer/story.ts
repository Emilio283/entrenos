import type { Member } from "@/lib/domain/types";
import type { Post, PostPhoto } from "@/lib/domain/posts";

type Slide = { post: Post; photo?: PostPhoto; id?: string; note?: string };

export function frames(post: Post): Slide[] {
  const notes = new Map(post.notes.map(note => [note.by, note.text.trim()]));
  const slides: Slide[] = post.photos.map(photo => {
    const note = notes.get(photo.by);
    notes.delete(photo.by);
    return { post, photo, id: photo.id, note: photo.once ? undefined : note };
  });
  for (const [by, note] of notes) slides.push({ post, note, id: `note:${by}` });
  return slides.length ? slides : [{ post }];
}

export function slidesFor(posts: Post[]) {
  return posts.flatMap(frames);
}

export type Cursor = { post: string; photo?: string; comment?: string; opening?: boolean };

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
  return dy > Math.abs(dx) && (dy > 65 || (dy >= 32 && dy > ms * 0.6));
}

export function displayedIndex(slides: Slide[], target: number, ready?: Cursor) {
  if (!ready || !slides[target] || slides[target].photo?.once) return target;
  const previous = slides.findIndex(s => s.post.id === ready.post && s.id === ready.photo && !s.photo?.once);
  return previous < 0 ? target : previous;
}

export function storyTime(locale: string, at: string) {
  return new Intl.DateTimeFormat(locale, {
    timeStyle: "short", hourCycle: locale.startsWith("es") ? "h23" : undefined,
  }).format(new Date(at));
}

type Participant = Member & { left?: true };

export function viewerPeople(group: { members: Member[]; history?: Participant[] }, ids: string[]): Participant[] {
  const history = group.history ?? group.members;
  return ids.flatMap(id => history.filter(person => person.id === id));
}

// The answer for a one-time photo can arrive after its viewer has closed.
export function refreshOnceLeft(refresh: () => void) {
  let left = false;
  let revealed = false;
  return {
    enter() { left = false; },
    reveal() {
      if (left) refresh();
      else revealed = true;
    },
    leave() {
      left = true;
      if (revealed) refresh();
      revealed = false;
    },
  };
}
