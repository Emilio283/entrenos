import { standardTypes } from "./group-types";
import { syncResponses } from "./responses";
import { assignEmail } from "./people";
import type { Group, Person, State } from "./types";
import { currentMembers, groupsOf } from "./visibility";

export { groupTypePhoto } from "./group-types";

export class GroupError extends Error {
  constructor(code: string, readonly status = 400) {
    super(code);
  }
}

export function canCreate(email: string, creators = "") {
  return creators.toLowerCase().split(",").some(value => value.trim() === email);
}

export function soleGroup(groups: Group[], home?: Group) {
  if (groups.length === 1 && (!home || home.id === groups[0].id)) return groups[0];
}

export function administers(state: State, group: Group, email: string, bootstrap: boolean) {
  if (group.deleted) return false;
  if (!group.admins.length) return bootstrap;
  const actor = memberId(state, group, email);
  return !!actor && group.admins.includes(actor);
}

function memberId(state: State, group: Group, email: string) {
  const person = state.people.find(p => p.email?.toLowerCase() === email);
  return currentMembers(group).find(p => p.id === person?.id)?.id;
}

export type Fields = Record<string, unknown>;

function nameOf(value: unknown) {
  if (typeof value !== "string" || !value.trim()) throw new GroupError("missing");
  if (value.trim().length > 40) throw new GroupError("invalid");
  return value.trim();
}

function withProfile(state: State, email: string, id: string, joined = false) {
  const existing = state.people.find(person => person.email?.toLowerCase() === email);
  const person = existing ?? { id, email, joined, photo: null, messages: {}, language: null, theme: null };
  return {
    id: person.id,
    people: existing ? state.people.map(p => p === existing && joined ? { ...p, joined } : p)
      : [...state.people, person],
  };
}

function groupName(state: State, email: string, value: unknown, except?: string) {
  const name = nameOf(value);
  if (groupsOf(state, email).some(group => group.id !== except && group.name.toLowerCase() === name.toLowerCase())) {
    throw new GroupError("duplicateName");
  }
  return name;
}

export function createGroup(state: State, email: string, value: unknown, id: string, personId: string) {
  const name = groupName(state, email, value);
  const profile = withProfile(state, email, personId, true);
  const group = {
    id, name, admins: [profile.id], types: standardTypes.map(type => ({ ...type })), people: [{ id: profile.id, name: email.split("@")[0], joinedAt: new Date().toISOString() }],
  };
  return { ...state, people: profile.people, groups: [...state.groups, group] };
}

function replaceGroup(state: State, group: Group) {
  const previous = state.groups.find(item => item.id === group.id)!;
  const prior = new Map(previous.people.map(member => [member.id, member]));
  const people = group.people.map(member => {
    if (member.left || pending(member)) return member;
    const old = prior.get(member.id);
    if (!old || old.left || pending(old)) return { ...member, joinedAt: new Date().toISOString() };
    return old.joinedAt ? { ...member, joinedAt: old.joinedAt } : member;
  });
  const next = { ...state, groups: state.groups.map(item => item === previous ? { ...group, people } : item) };
  return state.responses?.length ? syncResponses(state, next) : next;
}

export function claimGroup(state: State, groupId: string, email: string) {
  const group = state.groups.find(item => item.id === groupId);
  if (!group || group.admins.length) return state;
  const id = memberId(state, group, email);
  if (!id) return state;
  return enter(replaceGroup(state, { ...group, admins: [id] }), groupId, email);
}

export function pending(member: { id: string; pending?: true }) {
  return member.pending === true;
}

export function hasEntered(state: State, group: Group, id: string) {
  const member = currentMembers(group).find(p => p.id === id);
  return !!member && !pending(member) && state.people.some(p => p.id === id && p.joined);
}

export function enter(state: State, groupId: string, email: string) {
  const group = groupsOf(state, email).find(item => item.id === groupId);
  if (!group) throw new GroupError("forbidden", 403);
  const id = memberId(state, group, email);
  const people = group.people.map(p => p.id === id ? { ...p, pending: undefined } : p);
  return replaceGroup({ ...state, people: state.people.map(p => p.id === id ? { ...p, joined: true } : p) },
    { ...group, people });
}

function departed(member: Group["people"][number]) {
  return { ...member, left: true as const, leftAt: new Date().toISOString() };
}

export type RoleAction = "promote" | "demote" | "remove" | "leave";

export function updateRole(state: State, groupId: string, email: string, id: string,
  action: RoleAction, replacement?: string, bootstrap = false) {
  const group = state.groups.find(item => item.id === groupId);
  if (!group || !currentMembers(group).some(p => p.id === id)) throw new GroupError("forbidden", 403);
  const actor = memberId(state, group, email);
  const allowed = administers(state, group, email, bootstrap);
  if (action === "leave" ? actor !== id || (!allowed && replacement !== undefined) : !allowed) {
    throw new GroupError("forbidden", 403);
  }
  const admins = new Set(group.admins);
  if (!admins.size && bootstrap && actor) admins.add(actor);
  const promote = (person: string) => {
    if (!hasEntered(state, group, person)) {
      throw new GroupError("not_joined");
    }
    admins.add(person);
  };
  if (action === "promote") {
    if (!actor) throw new GroupError("forbidden", 403);
    promote(id);
  } else if (action === "demote" || action === "remove" || action === "leave") {
    const wasAdmin = admins.delete(id);
    if (replacement !== undefined && replacement !== id && wasAdmin) promote(replacement);
    if (wasAdmin && !admins.size) throw new GroupError("last_admin", 409);
  } else {
    throw new GroupError("invalid");
  }
  const people = action === "remove" || action === "leave"
    ? group.people.map(p => p.id === id ? departed(p) : p) : group.people;
  return replaceGroup(state, { ...group, admins: [...admins], people });
}

export function markDeleted(state: State, id: string, email: string, name: string, bootstrap: boolean) {
  const group = state.groups.find(item => item.id === id);
  if (!group || !administers(state, group, email, bootstrap)) throw new GroupError("forbidden", 403);
  if (name !== group.name) throw new GroupError("conflict", 409);
  return replaceGroup(state, { ...group, deleted: true });
}

export function renameGroup(state: State, group: Group, fields: Fields, email: string) {
  if (fields.originalName !== group.name) throw new GroupError("conflict", 409);
  return replaceGroup(state, { ...group, name: groupName(state, email, fields.name, group.id) });
}

export function validEmail(email: string) {
  return !email.includes("..") &&
    /^(?!\.)[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}(?<!\.)@(?:gmail\.com|example\.test)$/.test(email);
}

export function addresses(value: string) {
  return [...new Set(value.toLowerCase().split(/[\s,;]+/).filter(Boolean))];
}

export function addPeople(state: State, group: Group, actor: string, value: unknown, seed: string) {
  if (typeof value !== "string") throw new GroupError("invalidEmail");
  const list = addresses(value);
  if (!list.length) throw new GroupError("invalidEmail");
  return list.reduce((next, email, index) => {
    const target = next.groups.find(item => item.id === group.id)!;
    return changeMember(next, target, actor, { name: email.split("@")[0].slice(0, 40), email }, seed + "-" + index);
  }, state);
}

export function changeMember(state: State, group: Group, actor: string, fields: Fields, newId: string, id?: string) {
  const current = state.people.find(person => person.id === id);
  if (id !== undefined && (!current || !currentMembers(group).some(member => member.id === id))) {
    throw new GroupError("forbidden", 403);
  }
  if (current && fields.originalEmail !== current.email) throw new GroupError("conflict", 409);
  const address = current?.email?.toLowerCase();
  const admin = current && (address === actor || group.admins.includes(current.id));
  const email = typeof fields.email === "string" ? fields.email.trim().toLowerCase() : "";
  if (admin && email !== address) throw new GroupError("forbidden", 403);
  const name = nameOf(fields.name);
  if (email !== address && !validEmail(email)) throw new GroupError("invalidEmail");
  if (current && hasEntered(state, group, current.id) && address && address !== email) throw new GroupError("forbidden", 403);
  const profile = withProfile(state, email, newId);
  if (currentMembers(group).some(member => member.id !== id && member.id === profile.id)) {
    throw new GroupError("duplicateEmail");
  }
  const legacy = current && !current.email;
  const next = legacy ? assignEmail(state, current.id, email) : { ...state, people: profile.people };
  const roster = next.groups.find(item => item.id === group.id)!;
  const memberId = legacy ? current.id : profile.id;
  const index = roster.people.findIndex(p => p.id === id);
  const previous = roster.people.find(p => p.id === memberId);
  const correcting = !!address && email !== address;
  const correctedName = correcting && name === address.split("@")[0].slice(0, 40)
    ? email.split("@")[0].slice(0, 40) : name;
  const member = {
    id: memberId,
    name: previous?.left ? previous.name : correctedName,
    ...(!current || legacy || correcting || (previous && pending(previous)) ? { pending: true as const } : {}),
  };
  const history = id !== undefined && correcting && state.workouts.some(w => w.shares.some(s => s.group === group.id) &&
    (w.createdBy === id || w.people.includes(id) || w.photos.some(p => p.by === id)));
  const people = roster.people.filter(p => p.id !== memberId && (p.id !== id || history))
    .map(p => p.id === id ? departed(p) : p);
  people.splice(index < 0 ? people.length : index, 0, member);
  return replaceGroup(next, { ...roster, people });
}

export function savePreferences(state: State, email: string, fields: Fields) {
  if (!groupsOf(state, email).length) throw new GroupError("forbidden", 403);
  const { language, theme } = fields;
  if ((language !== undefined && language !== "es" && language !== "en") ||
      (theme !== undefined && theme !== null && theme !== "light" && theme !== "dark")) {
    throw new GroupError("invalid");
  }
  const people = state.people.map<Person>(person => person.email?.toLowerCase() === email
    ? { ...person, language: language ?? person.language, theme: theme === undefined ? person.theme : theme }
    : person);
  return { ...state, people };
}
