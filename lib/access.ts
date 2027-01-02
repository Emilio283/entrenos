import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { redirect } from "next/navigation";
import { cache } from "react";
import { PEOPLE } from "./data";
import { administers, canCreate, createdBy, GROUP_LIMIT } from "./domain/groups";
import type { State } from "./domain/types";
import { currentMembers, groupsOf, leftGroup, membersOf, workoutsIn } from "./domain/visibility";
import { getSession } from "./session";
import { HOME_GROUP } from "./state";

const loadAccount = cache(async () => {
  const session = await getSession();
  if (!session) return null;
  const { state } = session;
  const person = state.people.find((profile) => profile.email?.toLowerCase() === session.email);
  return { email: session.email, state, person };
});

const routeAccount = new AsyncLocalStorage<ReturnType<typeof loadAccount>>();

export function currentAccount() {
  return routeAccount.getStore() ?? loadAccount();
}

export function withRouteAccount<T>(run: () => Promise<T>) {
  return routeAccount.run(loadAccount(), run);
}

export function markJoined(state: State, email: string): State {
  const profile = state.people.find((person) => person.email?.toLowerCase() === email);
  if (!profile || profile.joined || !groupsOf(state, email).length) return state;
  const people = state.people.map((person) => person === profile ? { ...person, joined: true } : person);
  return { ...state, people };
}

type Mode = "page" | "route";

class AccessError extends Error {
  constructor(readonly status: 401 | 403, left = false) {
    super(left ? "left_group" : status === 401 ? "signed_out" : "forbidden");
  }
}

function refuse(mode: Mode, status: 401 | 403, groupId: string, left = false): never {
  if (mode === "route") throw new AccessError(status, left);
  redirect("/?group=" + encodeURIComponent(groupId));
}

async function access(groupId: string, mode: Mode) {
  const account = await currentAccount();
  if (!account) refuse(mode, 401, groupId);
  const { state, person, email } = account;
  const group = state.groups.find((item) => item.id === groupId);
  if (!group || group.deleted) refuse(mode, 403, groupId, leftGroup(group, person?.id));
  return { group, state, person, email };
}

export async function requireMember(groupId: string, mode: Mode = "page") {
  const { state, group, person } = await access(groupId, mode);
  const me = membersOf(state, groupId).find((member) => member.id === person?.id);
  if (!me) refuse(mode, 403, groupId, leftGroup(group, person?.id));
  return { state, group, me };
}

export function bootstrapAdmin(group: string, email: string) {
  return group === HOME_GROUP && canCreate(email, process.env.GROUP_CREATORS);
}

// Only the founders are asked to link first: nobody else may learn that the home group exists.
export function homeAwaitingLink(state: State, email: string) {
  if (!canCreate(email, process.env.GROUP_CREATORS)) return;
  if (state.people.some(person => person.email?.toLowerCase() === email)) return;
  const home = state.groups.find(group => group.id === HOME_GROUP && !group.deleted);
  if (!home) return;
  const members = currentMembers(home);
  const unlinked = PEOPLE.some(({ id }) => members.some(member => member.id === id) &&
    state.people.some(person => person.id === id && !person.email));
  if (unlinked && workoutsIn(state, home.id).length) return home;
}

export async function requireAdmin(groupId: string, mode: Mode = "page") {
  const { group, state, email } = await access(groupId, mode);
  const bootstrap = bootstrapAdmin(groupId, email);
  if (!administers(state, group, email, bootstrap)) refuse(mode, 403, groupId);
  return { state, group, email };
}

export function checkMembership(state: State, groupId: string, email: string, id: string) {
  const person = state.people.find((profile) => profile.id === id);
  if (person?.email?.toLowerCase() !== email) throw new AccessError(403);
  if (!groupsOf(state, email).some(group => group.id === groupId))
    throw new AccessError(403, leftGroup(state.groups.find(g => g.id === groupId), id));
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

export type Creation = "open" | "full" | "none";

export function creation(state: State, email: string): Creation {
  if (homeAwaitingLink(state, email)) return "none";
  return createdBy(state, email) >= GROUP_LIMIT ? "full" : "open";
}
