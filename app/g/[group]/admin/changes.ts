import { createHash } from "node:crypto";
import { photoPrefix } from "@/lib/data";
import { administers, GroupError } from "@/lib/domain/groups";
import type { Group, Photo, State } from "@/lib/domain/types";
import { readFreshState } from "@/lib/state";
import { deletePhoto } from "@/lib/storage";

export const undoWindow = 30_000;

type Change = {
  correctedInvite?: string; token: string; email: string; expires: number; before: Group; saved: Group;
  restoredAccounts?: { id: string; email: string | null }[];
};
type Stored = State & { groupChanges?: Change[] };

export function saveKey(fields: unknown[], photo?: ArrayBuffer) {
  const hash = createHash("sha256").update(JSON.stringify(fields));
  if (photo) hash.update(new Uint8Array(photo));
  return hash.digest("hex");
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function unchanged(now: unknown, saved: unknown) {
  if (!same(now, saved)) throw new GroupError("conflict");
}

function revert<T>(now: T[], before: T[], saved: T[], key: (item: T) => string) {
  const find = (list: T[], id: string) => list.find(item => key(item) === id);
  const moved = !same(before.map(key), saved.map(key));
  let result = [...now];
  for (const id of new Set([...before, ...saved].map(key))) {
    const old = find(before, id);
    if (same(old, find(saved, id))) continue;
    unchanged(find(now, id), find(saved, id));
    if (old && !moved) {
      result = result.map(item => key(item) === id ? old : item);
      continue;
    }
    result = result.filter(item => key(item) !== id);
    if (!old) continue;
    const ahead = before.slice(0, before.indexOf(old)).filter(item => same(item, find(now, key(item)))).map(key);
    result.splice(result.findLastIndex(item => ahead.includes(key(item))) + 1, 0, old);
  }
  return result;
}

const byId = ({ id }: { id: string }) => id;

function revertGroup(now: Group, before: Group, saved: Group): Group {
  const next = { ...now };
  if (before.name !== saved.name) {
    unchanged(now.name, saved.name);
    unchanged(now.nameSave, saved.nameSave);
    next.name = before.name;
    next.nameSave = before.nameSave;
  }
  if (before.deleted !== saved.deleted) next.deleted = before.deleted;
  next.admins = revert(now.admins, before.admins, saved.admins, String);
  next.people = revert(now.people, before.people, saved.people, byId);
  next.types = revert(now.types, before.types, saved.types, byId);
  if (before.invitations || saved.invitations)
    next.invitations = revert(now.invitations ?? [], before.invitations ?? [], saved.invitations ?? [], byId);
  if (before.entries || saved.entries)
    next.entries = revert(now.entries ?? [], before.entries ?? [], saved.entries ?? [], byId);
  return next;
}

function withoutChange(later: Change, undone: Change): Change {
  const without = (group: Group) => revertGroup(group, undone.before, undone.saved);
  try {
    return { ...later, before: without(later.before), saved: without(later.saved) };
  } catch {
    return later;
  }
}

function restoredAccounts(before: Group, saved: Group, state: State) {
  const members = new Set(saved.people.filter(p => !p.left).map(p => p.id));
  const admins = new Set(saved.admins);
  return before.people.filter(p => !p.left && (!members.has(p.id) || (before.admins.includes(p.id) && !admins.has(p.id))))
    .map(({ id }) => ({ id, email: state.people.find(p => p.id === id)?.email?.toLowerCase() ?? null }));
}

export function remember(state: State, next: Stored, group: string, email: string, token: string, correctedInvite?: string): Stored {
  const before = state.groups.find(g => g.id === group)!;
  const saved = next.groups.find(g => g.id === group)!;
  const active = next.groupChanges?.filter(c => c.expires > Date.now()) ?? [];
  const addresses = new Map(next.people.map(p => [p.id, p.email]));
  if (state.people.some(p => addresses.get(p.id) !== p.email)) {
    return { ...next, groupChanges: active };
  }
  const actor = state.people.find(p => p.email?.toLowerCase() === email);
  const original = !before.admins.length && actor && before.people.some(p => p.id === actor.id && !p.left)
    ? { ...before, admins: [actor.id] } : before;
  const change = { token, email, correctedInvite, expires: Date.now() + undoWindow, before: original, saved,
    restoredAccounts: restoredAccounts(original, saved, state) };
  return { ...next, groupChanges: [...active, change] };
}

export function receipt(state: Stored, token: string) {
  return state.groupChanges?.find(c => c.token === token && c.expires > Date.now());
}

export function reverse(state: Stored, email: string, token: string, bootstrap = false): Stored {
  const change = receipt(state, token);
  if (!change || change.email !== email) throw new GroupError("expired");
  const { before } = change;
  const group = state.groups.find(g => g.id === before.id);
  if (!group) throw new GroupError("conflict");
  const actor = state.people.find(p => p.email?.toLowerCase() === email)?.id;
  const active = (list: Group) => list.people.some(p => p.id === actor && !p.left);
  const leaving = active(before) && !active(change.saved);
  if (!leaving && !administers(state, { ...group, deleted: undefined }, email, bootstrap)) throw new GroupError("forbidden", 403);
  const reverted = revertGroup(group, before, change.saved);
  unchanged(restoredAccounts(reverted, group, state), change.restoredAccounts ?? []);
  const added = group.types.filter(t => !before.types.some(old => old.id === t.id));
  const invited = group.people.filter(p => !before.people.some(old => old.id === p.id));
  if (state.workouts.some(w => added.some(t => t.id === w.type) ||
    (w.shares.some(s => s.group === group.id) && invited.some(p => w.people.includes(p.id))))) {
    throw new GroupError("conflict");
  }
  if (reverted.invitations?.some(i => !state.people.some(p => p.id === i.person && p.email?.toLowerCase() === i.email)))
    throw new GroupError("conflict");
  const restored = change.correctedInvite ? { ...reverted, invitations: reverted.invitations?.map(i =>
    i.id === change.correctedInvite ? { ...i, id: crypto.randomUUID() } : i) } : reverted;
  return { ...state, groups: state.groups.map(g => g === group ? restored : g),
    groupChanges: state.groupChanges?.flatMap((c, index, all) => c === change ? [] :
      c.before.id === group.id && index > all.indexOf(change) ? [withoutChange(c, change)] : [c]) };
}

export async function discardUnused(...photos: string[]) {
  if (!photos.length) return;
  const state: Stored | null = await readFreshState().catch(() => null);
  if (!state) return;
  await Promise.all(photos.map(async photo => {
    const attached = (entry: { photos: Photo[] }) => entry.photos.some(p => p.id === photo);
    const used = (group: Group) => group.photo === photo || group.types.some(t => t.photo === photo);
    if (state.people.some(p => p.photo === photoPrefix + photo) ||
        state.workouts.some(attached) || state.departures?.some(attached) ||
        state.groups.some(used) || state.groupChanges?.some(c => c.expires > Date.now() && used(c.before))) return;
    await deletePhoto("photos/" + photo + ".jpg").catch(() => {});
  }));
}
