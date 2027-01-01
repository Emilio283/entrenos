"use server";

import { canCreate, GroupError, markDeleted, updateRole, type RoleAction } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { HOME_GROUP, updateState } from "@/lib/state";

async function apply(group: string, change: (state: State, email: string, bootstrap: boolean) => State) {
  const session = await getSession();
  if (!session) return "signed_out";
  const { email } = session;
  const bootstrap = group === HOME_GROUP && canCreate(email, process.env.GROUP_CREATORS);
  try {
    await updateState(state => change(state, email, bootstrap));
    return null;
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
