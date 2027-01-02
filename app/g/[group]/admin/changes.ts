import { photoPrefix } from "@/lib/data";
import { createHash } from "node:crypto";
import { GroupError } from "@/lib/domain/groups";
  await Promise.all(photos.map(async photo => {
    const attached = (entry: { photos: Photo[] }) => entry.photos.some(p => p.id === photo);
    const used = (group: Group) => group.types.some(t => t.photo === photo);
    if (state.people.some(p => p.photo === photoPrefix + photo) ||
        state.workouts.some(attached) || state.departures?.some(attached) ||
        state.groups.some(used) || state.groupChanges?.some(c => c.expires > Date.now() && used(c.before))) return;
    await deletePhoto("photos/" + photo + ".jpg").catch(() => {});
  }));
import { deletePhoto } from "@/lib/storage";

export const undoWindow = 6000;

type Change = { correctedInvite?: string; token: string; email: string; expires: number; before: Group; version: string };
type Stored = State & { groupChanges?: Change[] };

function version(group: Group) {
  return createHash("sha256").update(JSON.stringify(group)).digest("hex");
}

export function remember(state: State, next: Stored, group: string, email: string, token: string, correctedInvite?: string): Stored {
  const before = state.groups.find(g => g.id === group)!;
  const saved = next.groups.find(g => g.id === group)!;
  const active = next.groupChanges?.filter(c => c.expires > Date.now() && c.before.id !== group) ?? [];
  const addresses = new Map(next.people.map(p => [p.id, p.email]));
  if (state.people.some(p => addresses.get(p.id) !== p.email)) {
    return { ...next, groupChanges: active };
  }
  const actor = state.people.find(p => p.email?.toLowerCase() === email);
  const original = !before.admins.length && actor && before.people.some(p => p.id === actor.id && !p.left)
    ? { ...before, admins: [actor.id] } : before;
  const change = { token, email, correctedInvite, expires: Date.now() + undoWindow, before: original, version: version(saved) };
  return { ...next, groupChanges: [...active, change] };
}

export function receipt(state: Stored, token: string) {
  return state.groupChanges?.find(c => c.token === token && c.expires > Date.now());
}

export function reverse(state: Stored, email: string, token: string): Stored {
  const change = receipt(state, token);
  if (!change || change.email !== email) throw new GroupError("expired");
  const { before } = change;
  const group = state.groups.find(g => g.id === before.id);
  if (!group || version(group) !== change.version) throw new GroupError("conflict");
  const added = group.types.filter(t => !before.types.some(old => old.id === t.id));
  const invited = group.people.filter(p => !before.people.some(old => old.id === p.id));
  if (state.workouts.some(w => added.some(t => t.id === w.type) ||
    (w.shares.some(s => s.group === group.id) && invited.some(p => w.people.includes(p.id))))) {
    throw new GroupError("conflict");
  }
  if (before.invitations?.some(i => !state.people.some(p => p.id === i.person && p.email?.toLowerCase() === i.email)))
    throw new GroupError("conflict");
  const restored = change.correctedInvite ? { ...before, invitations: before.invitations?.map(i =>
    i.id === change.correctedInvite ? { ...i, id: crypto.randomUUID() } : i) } : before;
  return { ...state, groups: state.groups.map(g => g === group ? restored : g),
    groupChanges: state.groupChanges?.filter(c => c !== change) };
}

export async function discardUnused(...photos: string[]) {
  if (!photos.length) return;
  const state: Stored | null = await readFreshState().catch(() => null);
  if (!state) return;
<<<<<<< HEAD
  await Promise.all(photos.map(async photo => {
    const used = (group: Group) => group.types.some(t => t.photo === photo);
    if (state.groups.some(used) || state.groupChanges?.some(c => c.expires > Date.now() && used(c.before))) return;
    await deletePhoto("photos/" + photo + ".jpg").catch(() => {});
  }));
=======
  const attached = (entry: { photos: Photo[] }) =>
    entry.photos.some(p => p.id === photo);
  if (state.people.some(p => p.photo === photoPrefix + photo) ||
      state.workouts.some(attached) || state.departures?.some(attached)) return;
  const used = (group: Group) => group.types.some(t => t.photo === photo);
  if (state.groups.some(used) || state.groupChanges?.some(c => c.expires > Date.now() && used(c.before))) return;
  await deletePhoto("photos/" + photo + ".jpg").catch(() => {});
>>>>>>> origin/main
}
