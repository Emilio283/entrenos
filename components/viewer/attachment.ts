import { shrink } from "@/lib/client/image";
import { joinWorkout, RequestError } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";

export type Selection = { file: Blob; owner: string };

const join: (group: string, post: string, photo: Blob, once: boolean,
  note?: string, owner?: string) => Promise<Post> = joinWorkout;

export async function attachPhoto(group: string, post: string, selection: Selection, once: boolean, account: string) {
  if (selection.owner !== account) throw new RequestError("wrong_account");
  return join(group, post, await shrink(selection.file), once, undefined, selection.owner);
}
