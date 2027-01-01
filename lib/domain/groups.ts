import { standardTypes } from "./group-types";
import { syncResponses } from "./responses";
import { assignEmail, canUndoEmail } from "./people";
import type { Group, Person, State } from "./types";
import { currentMembers, groupsOf, workoutsIn } from "./visibility";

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

function correctionScope(state: State & { groupChanges?: { expires: number; before: Group }[] }): State {
  const now = Date.now();
  const active = state.groupChanges?.filter(change => change.expires > now);
  if (!active?.length) return state;
  return { ...state, groups: state.groups.map(group => group.deleted
    ? active.find(change => change.before.id === group.id)?.before ?? group : group) };
}

function checkEmailChange(state: State, group: Group, id: string, replacingInvite = false) {
  const scope = correctionScope(state);
  if (scope.groups.some(g => !g.deleted && g.admins.includes(id))) throw new GroupError("isAdmin", 403);
  if (scope.groups.some(g => g.id !== group.id && currentMembers(g).some(m => m.id === id)))
    throw new GroupError("anotherGroup", 403);
  if (!replacingInvite && scope.groups.some(g => g.id !== group.id && g.people.some(m => m.id === id && m.left) &&
    workoutsIn(scope, g.id).some(w => w.people.includes(id)))) throw new GroupError("anotherGroup", 403);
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
  if (admin && email !== address) throw new GroupError("isAdmin", 403);
  const name = nameOf(fields.name);
  if (email !== address && !validEmail(email)) throw new GroupError("invalidEmail");
  if (current && email !== address) {
    const by = memberId(state, group, actor);
    if ((address || group.admins.length) && (!by || !group.admins.includes(by))) throw new GroupError("forbidden", 403);
    const replacingInvite = !hasEntered(state, group, current.id) && (current.joined || state.groups.some(g =>
      g.id !== group.id && g.people.some(member => member.id === current.id)));
    checkEmailChange(state, group, current.id, replacingInvite);
    if (replacingInvite) {
      const roster = { ...group, people: group.people.map(m => m.id === current.id ? departed(m) : m) };
      return changeMember(replaceGroup(state, roster), roster, actor, { email, name }, newId);
    }
    const unused = state.people.find(p => p.email?.toLowerCase() === email);
    if (unused) {
      if (unused.joined || unused.name || unused.photo || unused.correction ||
        state.groups.some(g => g.people.some(m => m.id === unused.id && !m.left)) ||
        state.workouts.some(w => w.people.includes(unused.id) || w.createdBy === unused.id) ||
        state.departures?.some(d => d.by === unused.id)) throw new GroupError("duplicateEmail");
      state = { ...state, people: state.people.map(p => p === unused ? { ...p, email: null } : p) };
    }
    const next = assignEmail(state, current.id, email);
    if (!address || !by) return next;
    const corrected = !current.name && !hasEntered(state, group, current.id) && name === address.split("@")[0].slice(0, 40)
      ? replaceGroup(next, { ...group, people: group.people.map(p => p.id === id
          ? { ...p, name: email.split("@")[0].slice(0, 40) } : p) }) : next;
    const correction = { id: crypto.randomUUID(), group: group.id, by, old: address, at: new Date().toISOString() };
    return { ...corrected, people: corrected.people.map(p => p.id === id ? { ...p, correction } : p) };
  }
  const profile = withProfile(state, email, newId);
  if (currentMembers(group).some(member => member.id !== id && member.id === profile.id)) {
    throw new GroupError("duplicateEmail");
  }
  const next = { ...state, people: profile.people };
  const roster = next.groups.find(item => item.id === group.id)!;
  const targetId = profile.id;
  const index = roster.people.findIndex(p => p.id === targetId);
  const previous = roster.people[index];
  const member = {
    id: targetId,
    name: previous?.left ? previous.name : name,
    ...(!current || (previous && pending(previous)) ? { pending: true as const } : {}),
  };
  const people = roster.people.filter(p => p.id !== targetId);
  people.splice(index < 0 ? people.length : index, 0, member);
  return replaceGroup(next, { ...roster, people });
}

export function undoEmail(state: State, email: string, key: string) {
  const person = state.people.find(p => p.correction?.id === key);
  const change = person?.correction;
  const group = state.groups.find(g => g.id === change?.group);
  if (!person || !change || !group || !groupsOf(state, email).includes(group) ||
    !currentMembers(group).some(m => m.id === person.id) ||
    (person.email !== email && !administers(state, group, email, false)) ||
    !canUndoEmail(change.at)) throw new GroupError("forbidden", 403);
  checkEmailChange(state, group, person.id);
  if (state.people.some(p => p.email?.toLowerCase() === change.old)) throw new GroupError("duplicateEmail");
  return assignEmail(state, person.id, change.old);
}

export function savePreferences(state: State, email: string, fields: Fields) {
  if (!groupsOf(state, email).length) throw new GroupError("forbidden", 403);
  if (typeof fields.undo === "string") return undoEmail(state, email, fields.undo);
  const { language, theme, group, line, muted } = fields;
  const name = fields.name === undefined ? undefined : nameOf(fields.name);
  if (name && name.length > 40) throw new GroupError("invalid");
  if (line !== undefined || muted !== undefined) {
    if (typeof group !== "string" || !groupsOf(state, email).some(g => g.id === group) ||
      (line !== undefined && (typeof line !== "string" || line.length > 280)) ||
      (muted !== undefined && typeof muted !== "boolean")) throw new GroupError("invalid");
  }
  if ((language != null && language !== "es" && language !== "en") ||
      (theme !== undefined && theme !== null && theme !== "light" && theme !== "dark")) {
    throw new GroupError("invalid");
  }
  const people = state.people.map<Person>(person => person.email?.toLowerCase() === email
    ? { ...person, name: name ?? person.name, language: language === undefined ? person.language : language,
        theme: theme === undefined ? person.theme : theme,
        muted: typeof muted === "boolean" && typeof group === "string"
          ? [...(person.muted ?? []).filter(id => id !== group), ...muted ? [group] : []] : person.muted,
        messages: typeof line === "string" && typeof group === "string"
          ? { ...person.messages, [group]: { ...(person.messages[group] ?? { photo: true, list: true }), line } }
          : person.messages }
    : person);
  return { ...state, people };
}
