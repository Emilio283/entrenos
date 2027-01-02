import { isPortrait } from "../data";
import type { Person, State } from "./types";

export function clearInvitations(state: State, person: string, email?: string) {
  const affected = state.groups.filter(g => g.invitations?.some(i => i.person === person && i.email !== email));
  if (!affected.length) return state.groups;
  return state.groups.map(group => affected.includes(group)
    ? { ...group, invitations: group.invitations!.filter(i => i.person !== person) } : group);
}

export function assignEmail(state: State, personId: string, address: string, source: "admin" | "verified" = "admin"): State {
  const email = address.trim().toLowerCase();
  const target = state.people.find((person) => person.id === personId);
  if (!target) throw new Error("Unknown person");
  const previous = state.people.find(
    (person) => person.id !== personId && person.email?.toLowerCase() === email,
  );
  if (previous) throw new Error("Email belongs to someone else");
  const version = target.email ? crypto.randomUUID() : target.version;
  const profile = { ...target, email, version, correction: undefined };
  const old = target.email?.toLowerCase();
  const groups = source === "verified" && old && old !== email
    ? state.groups.map(group => {
        if (!group.invitations?.some(i => i.person === personId && i.email === old)) return group;
        const invitations = group.invitations.map(i => i.person === personId && i.email === old
          ? { ...i, email, id: crypto.randomUUID() } : i);
        return { ...group, invitations };
      })
    : clearInvitations(state, personId, email);
  const claimed = groups.some(group => group.invitations?.some(i => i.claims === personId));
  return { ...state, groups: claimed ? groups.map(group => group.invitations
    ? { ...group, invitations: group.invitations.filter(i => i.claims !== personId) } : group) : groups,
  people: state.people.map(p => p === target ? profile : p) };
}

export function canTakeName(state: State, account: Person, old: Person) {
  const both = (ids: string[]) => ids.includes(account.id) && ids.includes(old.id);
  return account.joined && !account.correction && old.email === null && isPortrait(old.id) && !isPortrait(account.id) &&
    !state.groups.some(group => both(group.people.map(p => p.id))) && !state.workouts.some(workout => both(workout.people));
}

// The account moves to the old id: account ids are random, so replacing one cannot touch text that people wrote.
export function takeName(state: State, account: Person, old: Person): State {
  const moved: State = JSON.parse(JSON.stringify(state).replaceAll(JSON.stringify(account.id), JSON.stringify(old.id)));
  return { ...moved, people: moved.people.filter(p => p.id !== old.id || p.email !== null)
    .map(p => p.id === old.id ? { ...p, photo: p.photo ?? old.photo, messages: { ...old.messages, ...p.messages } } : p) };
}

export function canUndoEmail(at: string) {
  return Date.now() < Date.parse(at) + 7 * 86400000;
}
