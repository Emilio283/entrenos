import { standardTypes } from "./group-types";
import { assignEmail } from "./people";
import type { Group, Person, State } from "./types";
import { groupsOf } from "./visibility";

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
  return group.adminEmail
    ? group.adminEmail.toLowerCase() === email && groupsOf(state, email).includes(group)
    : bootstrap;
}

export type Fields = Record<string, unknown>;

function nameOf(value: unknown) {
  if (typeof value !== "string" || !value.trim()) throw new GroupError("missing");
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

export function createGroup(state: State, email: string, value: unknown, id: string, personId: string) {
  const name = nameOf(value);
  if (groupsOf(state, email).some(group => group.name.toLowerCase() === name.toLowerCase())) {
    throw new GroupError("duplicateName");
  }
  const profile = withProfile(state, email, personId, true);
  const group = {
    id, name, adminEmail: email, types: standardTypes.map(type => ({ ...type })), people: [{ id: profile.id, name: email.split("@")[0] }],
  };
  return { ...state, people: profile.people, groups: [...state.groups, group] };
}

function replaceGroup(state: State, group: Group) {
  return { ...state, groups: state.groups.map(item => item.id === group.id ? group : item) };
}

export function renameGroup(state: State, group: Group, fields: Fields) {
  return replaceGroup(state, { ...group, name: nameOf(fields.name) });
}

export function changeMember(state: State, group: Group, actor: string, fields: Fields | null, newId: string, id?: string) {
  const current = state.people.find(person => person.id === id);
  if (id !== undefined && (!current || !group.people.some(member => member.id === id))) {
    throw new GroupError("forbidden", 403);
  }
  if (current && fields && fields.originalEmail !== current.email) throw new GroupError("conflict", 409);
  const address = current?.email?.toLowerCase();
  const admin = address && (address === actor || address === group.adminEmail?.toLowerCase());
  const email = typeof fields?.email === "string" ? fields.email.trim().toLowerCase() : "";
  if (admin && (!fields || email !== address)) throw new GroupError("forbidden", 403);
  if (!fields) return replaceGroup(state, { ...group, people: group.people.filter(p => p.id !== id) });
  const name = nameOf(fields.name);
  if (email.length > 254 || email.includes("..") ||
    !/^(?!\.)[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}(?<!\.)@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)) {
    throw new GroupError("invalidEmail");
  }
  const profile = withProfile(state, email, newId);
  if (group.people.some(member => member.id !== id && member.id === profile.id)) {
    throw new GroupError("duplicateEmail");
  }
  const legacy = current && !current.email;
  const next = legacy ? assignEmail(state, current.id, email) : { ...state, people: profile.people };
  const member = { id: legacy ? current.id : profile.id, name };
  const people = id ? group.people.map(p => p.id === id ? member : p) : [...group.people, member];
  return replaceGroup(next, { ...group, people });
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
