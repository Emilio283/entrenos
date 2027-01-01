import type { Changes, Draft } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";

export function candidates(posts: Post[], date: string, me: string, draft?: Draft) {
  const today = posts.filter(post => post.date === date);
  if (!draft) return today.filter(post => !post.mine && post.people.includes(me)
    && !post.photos.some(photo => photo.by === me));
  return today.filter(post => !post.people.includes(me)
    && post.people.some(id => draft.people.includes(id)))
    .sort((a, b) => Number(b.type === draft.type) - Number(a.type === draft.type));
}

export function changes(post: Post, me: string, draft: Draft) {
  const result: Changes = {};
  if (post.type !== draft.type) result.type = draft.type;
  if (post.people.length !== draft.people.length || draft.people.some(id => !post.people.includes(id))) {
    result.people = draft.people;
  }
  if (draft.photo) result.photo = draft.photo;
  const original = post.photos.find(photo => photo.by === me);
  if (draft.photo || (original && original.once !== draft.once)) result.once = draft.once;
  return result;
}

export function pickerTypes(options: { id: string }[], original?: string) {
  const ids = options.map(option => option.id);
  if (original && !ids.includes(original)) ids.push(original);
  return ids;
}
