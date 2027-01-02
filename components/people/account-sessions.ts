"use server";

import { identity, startSession } from "@/lib/session";
import { updateState } from "@/lib/state";

export async function signOutOthers(viewer: string) {
  const user = await identity();
  if (!user?.person || user.person.id !== viewer) return false;
  const { email, person: { id }, name, picture, invite } = user;
  const version = crypto.randomUUID();
  const saved = await updateState(state => {
    const current = state.people.find(p => p.id === id && p.email?.toLowerCase() === email);
    if (!current || (current.version ?? "") !== user.version) return state;
    return { ...state, people: state.people.map(p => p === current ? { ...p, version } : p) };
  });
  if (!saved.people.some(p => p.id === id && p.version === version)) return false;
  await startSession(email, { id, name, picture, invite, version });
  return true;
}
