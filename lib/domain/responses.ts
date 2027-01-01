import { canUndoEmail } from "@/lib/domain/people";
import { typesIn } from "./group-types";
import { postsIn, type Post } from "./posts";
import type { Member, State, Workout } from "./types";
import { groupsOf, historyOf, membersOf, workoutsIn } from "./visibility";

export const kinds = ["heart", "fire", "strong", "clap", "laugh"] as const;
export type Kind = typeof kinds[number];
type Event = { by: string; at: string };
type Reaction = Event & { kind: Kind };
export type Note = Event & { id: string; text: string; replyTo: string | null };
export type Thread = {
  group: string;
  workout: string;
  reactions: Reaction[];
  comments: Note[];
  locks?: { photo: string; readers: string[]; comments: string[] }[];
  tags?: (Event & { to: string })[];
  deleted?: { note: Note; until: string }[];
};
export type Summary = { count: number; reactions?: Reaction[]; comments?: Note[] };

export function pruneResponses(state: State): State {
  if (!state.responses?.length) return state;
  const shares = new Map(state.workouts.map(w => [w.id, w.shares]));
  const responses = state.responses.filter(r => shares.get(r.workout)?.some(s => s.group === r.group));
  return responses.length === state.responses.length ? state : { ...state, responses };
}

function thread(state: State, group: string, workout: string): Thread {
  return state.responses?.find(r => r.group === group && r.workout === workout)
    ?? { group, workout, reactions: [], comments: [] };
}

function visible(data: Thread, post: Post, me: string, members: Member[]): Summary {
  const ids = new Set(members.map(m => m.id));
  const hidden = new Set(data.locks?.filter(lock => !lock.readers.includes(me)).flatMap(lock => lock.comments));
  const comments = data.comments.filter(c => ids.has(c.by) && !hidden.has(c.id))
    .map(c => c.replyTo && !ids.has(c.replyTo) ? { ...c, replyTo: null } : c);
  const count = comments.length;
  if (post.photos.some(p => p.once && !p.opened && p.by !== me)) return { count };
  return { count, comments, reactions: data.reactions.filter(r => ids.has(r.by)) };
}

export class ResponseError extends Error {
  constructor(readonly status: number) { super(); }
}

export function respond(state: State, group: string, workout: string, me: string,
  action: string, body: Record<string, unknown>, at: string) {
  const post = postsIn(state, group, me).find(p => p.id === workout);
  if (!post) throw new ResponseError(404);
  const members = membersOf(state, group);
  const previous = thread(state, group, workout);
  const view = visible(previous, post, me, members);
  if (action === "read") return { state, view };
  if (!view.comments) throw new ResponseError(403);
  const next = { ...previous, deleted: previous.deleted?.filter(d => d.until > at) ?? [] };
  const { kind, text, replyTo = null, id } = body;
  switch (action) {
    case "react": {
      const choice = kinds.find(k => k === kind);
      if (!choice && kind !== null) throw new ResponseError(400);
      next.reactions = next.reactions.filter(r => r.by !== me);
      if (choice) next.reactions.push({ by: me, kind: choice, at });
      break;
    }
    case "add": {
      if (typeof text !== "string" || !text.trim() || text.length > 280) throw new ResponseError(400);
      if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw new ResponseError(400);
      const existing = next.comments.find(c => c.id === id);
      if (existing) {
        if (existing.by !== me || existing.text !== text.trim() || existing.replyTo !== replyTo)
          throw new ResponseError(409);
        return { state, view };
      }
      if (previous.deleted?.some(d => d.note.id === id)) throw new ResponseError(409);
      if (replyTo !== null && (typeof replyTo !== "string" || !view.comments.some(c => c.by === replyTo)))
        throw new ResponseError(400);
      next.comments = [...next.comments, { by: me, at, id, text: text.trim(), replyTo }];
      break;
    }
    case "delete": {
      const note = next.comments.find(c => c.id === id);
      if (!note) throw new ResponseError(404);
      if (note.by !== me) throw new ResponseError(403);
      next.comments = next.comments.filter(c => c !== note);
      next.deleted.push({ note, until: new Date(Date.parse(at) + 15000).toISOString() });
      break;
    }
    case "restore": {
      const entry = next.deleted.find(d => d.note.id === id);
      if (!entry) throw new ResponseError(404);
      if (entry.note.by !== me) throw new ResponseError(403);
      next.deleted = next.deleted.filter(d => d !== entry);
      next.comments = [...next.comments, entry.note].sort((a, b) => a.at.localeCompare(b.at));
      break;
    }
    default: throw new ResponseError(400);
  }
  const responses = [...(state.responses ?? []).filter(r => r !== previous), next];
  return { state: { ...state, responses }, view: visible(next, post, me, members) };
}

export type Notice = Event & {
  unread: boolean;
  group: string;
  post: Post;
  kind: "tag" | "reaction" | "reply" | "comment";
  more?: number;
  note?: Pick<Note, "id" | "text">;
};

export function invitationsFor(state: State, email: string, me: string) {
  if (!state.people.some(p => p.id === me && p.email?.toLowerCase() === email)) return [];
  return state.groups.flatMap(group => group.deleted ? [] : (group.invitations ?? [])
    .filter(i => i.person === me && i.email === email)
    .map(i => ({
      id: i.id, group: group.name, deferred: !!i.deferred,
      by: historyOf(state, group.id).find(m => m.id === i.by)?.name ?? state.people.find(p => p.id === i.by)?.name ?? "",
      count: group.people.some(m => m.id === me) ? workoutsIn(state, group.id).filter(w => w.people.includes(me)).length : 0,
    })));
}

export function inbox(state: State, email: string, me: string, deferred: Record<string, string> = {}) {
  const person = state.people.find(p => p.id === me);
  const read = person?.bellReadAt ?? "";
  const rows: Notice[] = [];
  const groups = groupsOf(state, email).map(group => {
    const { id, name } = group;
    const members = membersOf(state, id);
    for (const post of postsIn(state, id, me)) {
      const data = thread(state, id, post.id);
      const base = { group: id, post };
      const view = visible(data, post, me, members);
      const key = JSON.stringify([id, post.id]);
      const last = person?.bellDeferred?.[key] ?? read;
      if (!view.comments && (data.comments.length || data.reactions.length)) deferred[key] = last;
      if (post.people.includes(me)) {
        const tag = data.tags?.find(t => t.to === me);
        if (tag && tag.by !== me && members.some(m => m.id === tag.by))
          rows.push({ ...base, kind: "tag", unread: tag.at > read, by: tag.by, at: tag.at });
        const others = view.reactions?.filter(r => r.by !== me).sort((a, b) => b.at.localeCompare(a.at));
        if (others?.length) rows.push({ ...base, ...others[0], kind: "reaction", unread: others[0].at > last, more: others.length - 1 });
      }
      for (const { by, at, replyTo, id, text } of view.comments ?? []) {
        if (by === me || (replyTo !== me && !post.people.includes(me))) continue;
        rows.push({ ...base, by, at, unread: at > last, kind: replyTo === me ? "reply" : "comment", note: { id, text } });
      }
    }
    return { id, name, members, history: historyOf(state, id), types: typesIn(state, group) };
  });
  const corrections = state.people.flatMap(p => {
    const c = p.correction;
    if (!c) return [];
    const group = state.groups.find(g => g.id === c.group);
    const members = groups.find(g => g.id === c.group)?.members;
    const target = members?.find(m => m.id === p.id);
    if (!group || !target || (p.id !== me && !group.admins.includes(me))) return [];
    const actor = historyOf(state, group.id).find(m => m.id === c.by);
    if (!actor) return [];
    const by = actor.name;
    return [{ id: c.id, at: c.at, by, who: target.name, mine: me === p.id,
      undo: canUndoEmail(c.at) }];
  });
  const invitations = invitationsFor(state, email, me);
  const entries = state.groups.flatMap(group => {
    const active = groups.find(g => g.id === group.id);
    if (!active || !group.admins.includes(me)) return [];
    return (group.entries ?? []).filter(e => (e.by ?? group.admins[0]) === me).map(e => ({
      id: e.id, group: group.id, who: active.history.find(m => m.id === e.person)?.name,
      at: e.at, unread: e.at > read,
    }));
  });
  return { invitations, entries, corrections, rows: rows.filter(row => !person?.muted?.includes(row.group)).sort((a, b) => b.at.localeCompare(a.at)), groups, read };
}

function privatePhotos(state: State, group: string, workout?: Workout) {
  const members = state.groups.find(g => g.id === group)?.people;
  return workout?.photos.filter(p => p.once && members?.some(m => m.id === p.by)) ?? [];
}

export function syncResponses(before: State, after: State, actor?: string, at?: string): State {
  const clean = pruneResponses(after);
  const previous = new Map(before.workouts.map(w => [w.id, w]));
  const responses = new Set(clean.responses);
  let changed = false;
  for (const w of after.workouts) {
    const old = previous.get(w.id);
    if (old === w && before.groups === after.groups) continue;
    for (const { group } of w.shares) {
      const existed = old?.shares.some(s => s.group === group);
      const prior = old && existed ? old.people : [];
      const past = privatePhotos(before, group, old);
      const current = privatePhotos(after, group, w);
      const removed = past.filter(p => !current.some(n => n.id === p.id));
      if (!removed.length && current.length === past.length && prior.length === w.people.length &&
        prior.every(id => w.people.includes(id))) continue;
      const data = thread(clean, group, w.id);
      if (!old && responses.has(data)) continue;
      const tags = (data.tags ?? []).filter(t => w.people.includes(t.to));
      if (actor && at && (!old || existed)) {
        for (const to of w.people) {
          if (!prior.includes(to) && to !== actor) tags.push({ to, by: actor, at });
        }
      }
      const locks = (data.locks ?? []).filter(lock => !current.some(p => p.id === lock.photo));
      const comments = [...data.comments.map(c => c.id), ...(data.deleted ?? []).map(d => d.note.id)];
      if (comments.length) {
        for (const photo of removed) {
          locks.push({ photo: photo.id, readers: [photo.by, ...photo.seenBy], comments });
        }
      }
      responses.delete(data);
      responses.add({ ...data, tags, locks });
      changed = true;
    }
  }
  return changed ? { ...clean, responses: [...responses] } : clean;
}
