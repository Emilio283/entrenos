import { canAttach } from "@/components/news/rules";
import type { Changes, Draft } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";

export function candidates(posts: Post[], date: string, me: string, draft?: Draft) {
  const today = posts.filter(post => post.date === date);
  if (!draft) return today.filter(post => !post.mine && canAttach(post, me));
  return today.filter(post => !post.people.includes(me)
    && post.people.some(id => draft.people.includes(id)))
    .sort((a, b) => Number(b.type === draft.type) - Number(a.type === draft.type));
}

export function changes(post: Post, me: string, draft: Draft) {
  const add = draft.people.filter(id => !post.people.includes(id));
  const remove = post.people.filter(id => !draft.people.includes(id));
  const result: Changes = {};
  if (draft.note !== undefined && draft.note !== post.notes.find(n => n.by === me)?.text) result.note = draft.note;
  if (post.type !== draft.type) result.type = draft.type;
  if (draft.photo) result.photo = draft.photo;
  const original = post.photos.find(photo => photo.by === me);
  if (draft.photo || (original && original.once !== draft.once)) result.once = draft.once;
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
