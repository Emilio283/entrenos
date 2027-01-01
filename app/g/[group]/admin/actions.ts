"use server";

import { bootstrapAdmin } from "@/lib/access";
import { discardUnused, receipt, remember, reverse } from "@/app/g/[group]/admin/changes";
import { enter, GroupError, markDeleted, updateRole, type RoleAction } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { updateState } from "@/lib/state";

async function apply(group: string, change: (state: State, email: string, bootstrap: boolean) => State) {
  const session = await getSession();
  if (!session) return "signed_out";
  const { email } = session;
  const bootstrap = bootstrapAdmin(group, email);
  try {
    const undo = crypto.randomUUID();
    await updateState(state => remember(state, change(state, email, bootstrap), group, email, undo));
    return { undo };
  } catch (error) {
    if (error instanceof GroupError) return error.message;
    throw error;
  }
}

export async function changeRole(group: string, id: string, action: RoleAction, replacement?: string) {
  return apply(group, (state, email, bootstrap) => updateRole(state, group, email, id, action, replacement, bootstrap));
}

export async function deleteGroup(group: string, name: string) {
  return apply(group, (state, email, bootstrap) => markDeleted(state, group, email, name, bootstrap));
}

export async function enterGroup(group: string) {
  const session = await getSession();
  if (!session) return "signed_out";
  try {
    await updateState(state => enter(state, group, session.email));
    return null;
  } catch (error) {
    if (error instanceof GroupError) return error.message;
    throw error;
  }
}

export async function undoGroup(token: string) {
  const session = await getSession();
  if (!session) return null;
  let id = "";
  let photos: string[] = [];
  try {
    await updateState(state => {
      const next = reverse(state, session.email, token);
      const before = receipt(state, token)!.before;
      id = before.id;
      photos = state.groups.find(g => g.id === id)!.types.flatMap(t =>
        t.photo && !before.types.some(old => old.photo === t.photo) ? [t.photo] : []);
      return next;
    });
    await Promise.all(photos.map(discardUnused));
    return id;
  } catch (error) {
    if (error instanceof GroupError) return null;
    throw error;
  }
}
