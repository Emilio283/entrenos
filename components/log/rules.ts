import { canAttach } from "@/components/news/rules";
import type { Changes, Draft } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";

export function candidates(posts: Post[], date: string, me: string, draft?: Draft, confirmed = draft?.confirmed) {
  const today = posts.filter(post => post.date === date && !confirmed?.includes(post.id));
  if (!draft) return today.filter(post => !post.mine && canAttach(post, me));
  return today.filter(post => !post.people.includes(me)
    && post.people.some(id => draft.people.includes(id)))
    .sort((a, b) => Number(b.type === draft.type) - Number(a.type === draft.type));
}

export function changes(post: Post, me: string, draft: Draft, erase?: "photo" | "both") {
  const add = draft.people.filter(id => !post.people.includes(id));
  const remove = post.people.filter(id => !draft.people.includes(id));
  const result: Changes = {};
  if (draft.note !== undefined && draft.note !== (post.notes.find(n => n.by === me)?.text ?? "")) result.note = draft.note;
  if (post.type !== draft.type) result.type = draft.type;
  if (erase) {
    result.photo = null;
    if (erase === "both") result.note = "";
  } else if (draft.photo) result.photo = draft.photo;
  const original = post.photos.find(photo => photo.by === me);
  if (!erase && (draft.photo || (original && original.once !== draft.once))) result.once = draft.once;
  return { ...result, ...(add.length && { add }), ...(remove.length && { remove }) };
}

export function missingCompanions(post: Post, draft: Draft, me: string) {
  return draft.people.filter(id => id !== me && !post.people.includes(id));
}

export function previewPhoto(photos: PostPhoto[], me: string) {
  return photos.find(photo => photo.by === me) ?? photos.find(photo => !photo.once) ?? photos[0];
}

export function pickerTypes(options: { id: string }[], original?: string) {
  const ids = options.map(option => option.id);
  if (original && !ids.includes(original)) ids.push(original);
  return ids;
}

export function notePreview(text: string, fits: (value: string) => boolean) {
  if (fits(text)) return text;
  const parts = Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), p => p.segment);
  let low = 0;
  let high = parts.length;
  const shorten = (count: number) => parts.slice(0, count).join("").replace(/[.\s…]+$/u, "") + "…";
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2);
    if (fits(shorten(mid))) low = mid;
    else high = mid;
  }
  return shorten(low);
}

export function committed(posts: Post[], draft: Draft, me: string, target?: string) {
  if (!target) return posts.find(post => post.mine && post.id === draft.id);
  return posts.find(post => post.id === target && post.people.includes(me)
    && ((!draft.photo && !draft.attempt?.missingPhoto) || post.photos.some(photo => photo.by === me)));
}

export function privateNote(post: Post, me: string, draft: Draft) {
  return post.photos.some(photo => photo.by === me && photo.once)
    && (!!draft.note || post.notes.some(note => note.by === me));
}
