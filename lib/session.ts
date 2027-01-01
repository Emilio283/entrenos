import "server-only";
import { cache } from "react";
import { signedCookie } from "./signed-cookie";
import { readState } from "./state";
import { groupsOf, hasInvitation } from "./domain/visibility";

type Identity = { invite?: string; email: string; id?: string; name?: string; picture?: string; version?: string };
const session = signedCookie<Identity>("session", 90 * 86400);
export const endSession = session.clear;

export const identity = cache(async () => {
  const value = await session.read();
  if (!value) return null;
  const state = await readState();
  const person = state.people.find(p => p.email?.toLowerCase() === value.email);
  const version = value.version ?? "";
  if ((person?.version ?? "") !== version || (value.id && person?.id !== value.id)) return null;
  return { ...value, version, state, person };
});

export async function getSession() {
  const user = await identity();
  if (!user || (user.person && !user.person.name &&
    (groupsOf(user.state, user.email).length || hasInvitation(user.state, user.email)))) return null;
  return { email: user.email };
}

export function startSession(email: string, profile?: Omit<Identity, "email">) {
  return session.write({ ...profile, email: email.trim().toLowerCase() });
}
