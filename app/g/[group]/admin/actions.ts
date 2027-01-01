"use server";

import { canCreate, GroupError, updateRole, type RoleAction } from "@/lib/domain/groups";
import { getSession } from "@/lib/session";
import { HOME_GROUP, updateState } from "@/lib/state";

export async function changeRole(group: string, id: string, action: RoleAction, replacement?: string) {
  const session = await getSession();
  if (!session) return "signed_out";
  const { email } = session;
  const bootstrap = group === HOME_GROUP && canCreate(email, process.env.GROUP_CREATORS);
  try {
    await updateState(state => updateRole(state, group, email, id, action, replacement, bootstrap));
    return null;
  } catch (error) {
    if (error instanceof GroupError) return error.message;
    throw error;
  }
}
