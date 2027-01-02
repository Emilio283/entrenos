"use server";

import { bootstrapAdmin, requireAdmin } from "@/lib/access";
import { discardUnused, receipt, remember, reverse } from "@/app/g/[group]/admin/changes";
import { addresses, validEmail, enter, GroupError, markDeleted, updateRole, type RoleAction } from "@/lib/domain/groups";
import { historyOf, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";
import type { State } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { updateState } from "@/lib/state";

export async function invitationDetails(groupId: string, value: string) {
  const { state, group } = await requireAdmin(groupId, "route");
  const emails = new Set(addresses(value).filter(validEmail));
  const known = state.people.filter(p => p.name && p.email && emails.has(p.email.toLowerCase()));
  const former = historyOf(state, group.id).filter(m => m.left && known.some(p => p.id === m.id));
  const workouts = former.length ? workoutsIn(state, group.id) : [];
  return { known: !!known.length, returning: former.map(m => ({
    name: m.name.split(" ")[0], count: countFor(workouts, m.id),
  })).filter(m => m.count > 0) };
}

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
      const before = receipt(state, token)?.before;
      if (!before) throw new GroupError("expired");
      const next = reverse(state, session.email, token, bootstrapAdmin(before.id, session.email));
      id = before.id;
      photos = state.groups.find(g => g.id === id)!.types.flatMap(t =>
        t.photo && !before.types.some(old => old.photo === t.photo) ? [t.photo] : []);
      return next;
    });
    await discardUnused(...photos);
    return id;
  } catch (error) {
    if (error instanceof GroupError) return null;
    throw error;
  }
}
