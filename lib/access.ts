import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { State } from "./domain/types";
import { groupsOf, membersOf } from "./domain/visibility";
import { getSession } from "./session";
import { HOME_GROUP, readState } from "./state";

export const currentAccount = cache(async () => {
  const session = await getSession();
  if (!session) return null;
  const state = await readState();
  const person = state.people.find((profile) => profile.email?.toLowerCase() === session.email);
  return { email: session.email, state, person };
});

export function markJoined(state: State, email: string): State {
  const profile = state.people.find((person) => person.email?.toLowerCase() === email);
  if (!profile || profile.joined || !groupsOf(state, email).length) return state;
  const people = state.people.map((person) => person === profile ? { ...person, joined: true } : person);
  return { ...state, people };
}

type Mode = "page" | "route";

class AccessError extends Error {
  constructor(readonly status: 401 | 403) {
    super(status === 401 ? "signed_out" : "forbidden");
  }
}

function refuse(mode: Mode, status: 401 | 403, groupId: string): never {
  if (mode === "route") throw new AccessError(status);
  redirect("/?group=" + encodeURIComponent(groupId));
}

async function access(groupId: string, mode: Mode) {
  const account = await currentAccount();
  if (!account) refuse(mode, 401, groupId);
  const { state, person, email } = account;
  const group = state.groups.find((item) => item.id === groupId);
  if (!group) refuse(mode, 403, groupId);
  return { group, state, person, email };
}

export async function requireMember(groupId: string, mode: Mode = "page") {
  const { state, group, person } = await access(groupId, mode);
  const me = membersOf(state, groupId).find((member) => member.id === person?.id);
  if (!me) refuse(mode, 403, groupId);
  return { state, group, me };
}

export async function requireAdmin(groupId: string, mode: Mode = "page") {
  const { group, state, email, person } = await access(groupId, mode);
  const creators = process.env.GROUP_CREATORS?.toLowerCase().split(",").map((item) => item.trim());
  const listed = group.people.some((member) => member.id === person?.id);
  const allowed = group.adminEmail
    ? group.adminEmail.toLowerCase() === email && listed
    : groupId === HOME_GROUP && creators?.includes(email);
  if (!allowed) refuse(mode, 403, groupId);
  return { state, group, email };
}

export function checkMembership(state: State, groupId: string, email: string, id: string) {
  const person = state.people.find((profile) => profile.id === id);
  if (
    person?.email?.toLowerCase() !== email ||
    !groupsOf(state, email).some((group) => group.id === groupId)
  ) throw new AccessError(403);
}

export async function memberRoute(
  groupId: string,
  run: (access: Awaited<ReturnType<typeof requireMember>>) => Promise<Response>,
) {
  try {
    return await run(await requireMember(groupId, "route"));
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    return Response.json({ error: error.message }, { status: error.status });
  }
}
