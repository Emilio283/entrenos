import { addPeople, administers, GroupError, replaceGroup } from "./groups";
import { canTakeName, takeName } from "./people";
import type { State } from "./types";
import { currentMembers } from "./visibility";

export function findInvitation(state: State, id: string, email?: string) {
  for (const group of state.groups) {
    if (group.deleted) continue;
    const invite = group.invitations?.find(i => i.id === id);
    if (!invite || (email && invite.email !== email)) continue;
    const person = state.people.find(p => p.id === invite.person && p.email?.toLowerCase() === invite.email);
    if (person) return { group, invite, person };
  }
}

export function withdraw(state: State, id: string, email: string, correction?: string, bootstrapGroup?: string) {
  const found = findInvitation(state, id);
  if (!found || !administers(state, found.group, email, bootstrapGroup === found.group.id)) throw new GroupError("forbidden", 403);
  const group = { ...found.group, invitations: found.group.invitations!.filter(i => i.id !== id) };
  const next = replaceGroup(state, group);
  if (correction === undefined) return next;
  if (/[\s,;]/.test(correction.trim())) throw new GroupError("invalidEmail");
  return addPeople(next, group, email, correction, crypto.randomUUID());
}

export function respond(state: State, id: string, email: string, action: string) {
  const found = findInvitation(state, id, email);
  if (!found) {
    if (action === "accept" && state.groups.some(g => g.people.some(m => m.accepted === id &&
      !m.left && !g.deleted && state.people.some(p => p.id === m.id && p.email?.toLowerCase() === email)))) return state;
    throw new GroupError("forbidden", 403);
  }
  const { group, invite, person } = found;
  const old = invite.claims !== person.id && state.people.find(p => p.id === invite.claims);
  if (action === "accept" && old) {
    if (!canTakeName(state, person, old)) throw new GroupError("forbidden", 403);
    return respond(takeName(state, person, old), id, email, action);
  }
  if (action === "defer") return replaceGroup(state, { ...group,
    invitations: group.invitations!.map(i => i === invite ? { ...i, deferred: true } : i) });
  const invitations = group.invitations!.filter(i => i !== invite);
  if (action === "decline") return replaceGroup(state, { ...group, invitations });
  if (action !== "accept" || !person.joined || (invite.claims !== person.id && currentMembers(group).some(m => m.id === person.id)))
    throw new GroupError("forbidden", 403);
  const previous = group.people.find(m => m.id === person.id);
  const member = { id: person.id, name: previous?.name ?? invite.name, accepted: id };
  const people = previous ? group.people.map(m => m === previous ? member : m) : [...group.people, member];
  const recipient = invite.by && group.admins.includes(invite.by) ? invite.by : group.admins[0];
  const entries = previous ? group.entries : [...group.entries ?? [],
    { id, person: person.id, inviter: invite.by, by: recipient, at: new Date().toISOString() }];
  return replaceGroup(state, { ...group, invitations, entries, people, admins: group.admins.filter(a => a !== person.id) });
}
