"use server";

import { currentAccount } from "@/lib/access";
import { updateState } from "@/lib/state";
import { deletePhoto } from "@/lib/storage";
import { prune } from "@/app/api/groups/[group]/workouts/undo";
import type { Photo } from "@/lib/domain/types";
import { changePast, pastId, undoPast } from "./change";

export async function updatePast(action: { group: string; id: string; type: string | null } | { undo: string }) {
  const account = await currentAccount();
  if (!account?.person) throw new Error("signed_out");
  const { person, email } = account;
  const key = crypto.randomUUID();
  const expired: Photo[] = [];
  const saved = await updateState(state => {
    expired.length = 0;
    if (!state.people.some(p => p.id === person.id && p.email?.toLowerCase() === email && p.version === person.version))
      throw new Error("forbidden");
    const next = "undo" in action ? undoPast(state, person.id, action.undo)
      : changePast(state, person.id, action.group, action.id, action.type, key);
    return prune(next, expired);
  });
  await Promise.all(expired.map(p => deletePhoto("photos/" + p.id + ".jpg").catch(console.error)));
  const id = "undo" in action ? undefined : pastId(saved, person.id, action.group, action.id, action.type);
  return { key, id };
}
