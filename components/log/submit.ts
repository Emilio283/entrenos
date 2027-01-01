import { joinWorkout, saveWorkout, type Draft } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";

const join: (group: string, target: string, photo: Blob | null, once: boolean,
  note?: string, owner?: string) => Promise<Post> = joinWorkout;

export function submitDraft(group: string, owner: string, draft: Draft, target?: string) {
  if (target) return join(group, target, draft.photo, draft.once, draft.note, owner);
  const owned = { ...draft, owner };
  return saveWorkout(group, owned);
}
