import type { State } from "./types";

export function clearInvitations(state: State, person: string, email?: string) {
  const affected = state.groups.filter(g => g.invitations?.some(i => i.person === person && i.email !== email));
  if (!affected.length) return state.groups;
  return state.groups.map(group => affected.includes(group)
    ? { ...group, invitations: group.invitations!.filter(i => i.person !== person) } : group);
}

export function assignEmail(state: State, personId: string, address: string): State {
  const email = address.trim().toLowerCase();
  const target = state.people.find((person) => person.id === personId);
  if (!target) throw new Error("Unknown person");
  const previous = state.people.find(
    (person) => person.id !== personId && person.email?.toLowerCase() === email,
  );
  if (previous) throw new Error("Email belongs to someone else");
  const version = target.email ? crypto.randomUUID() : target.version;
  const profile = { ...target, email, version, correction: undefined };
  const groups = clearInvitations(state, personId, email);
  return { ...state, groups, people: state.people.map(p => p === target ? profile : p) };
}

export function canUndoEmail(at: string) {
  return Date.now() < Date.parse(at) + 7 * 86400000;
}
