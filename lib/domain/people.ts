import type { State } from "./types";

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
  return { ...state, people: state.people.map(p => p === target ? profile : p) };
}

export function canUndoEmail(at: string) {
  return Date.now() < Date.parse(at) + 7 * 86400000;
}
