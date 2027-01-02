import { canUndoEmail } from "@/lib/domain/people";
import { typesIn } from "./group-types";
import { postsIn, type Post } from "./posts";
import type { Member, Photo, State, Workout } from "./types";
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
  locks?: { photo: string; readers: string[]; comments: string[]; exhausted?: boolean }[];
  tags?: (Event & { to: string })[];
  deleted?: { note: Note; until: string; digest?: string }[];
};
export type Summary = { count: number; reactions?: Reaction[]; comments?: Note[] };

export function pruneResponses(state: State): State {
  if (!state.responses?.length) return state;
  const workouts = new Set(state.workouts.map(w => w.id));
  const groups = new Set(state.groups.map(g => g.id));
  const responses = state.responses.filter(r => workouts.has(r.workout) && groups.has(r.group));
  return responses.length === state.responses.length ? state : { ...state, responses };
}

function thread(state: State, group: string, workout: string): Thread {
  return state.responses?.find(r => r.group === group && r.workout === workout)
    ?? { group, workout, reactions: [], comments: [] };
}

function protect(data: Thread, photos: Photo[]) {
  if (!photos.length) return data;
  const comments = [...data.comments.map(c => c.id), ...(data.deleted ?? []).map(d => d.note.id)];
  const locks = new Map(data.locks?.map(lock => [lock.photo, lock]));
  for (const photo of photos) {
    locks.set(photo.id, {
      photo: photo.id, readers: [photo.by, ...photo.seenBy], comments, exhausted: !!photo.exhaustedIn,
    });
  }
  return { ...data, locks: [...locks.values()] };
}

function expired(state: State, post: Post) {
  if (!post.photos.some(p => p.once)) return [];
  return state.workouts.find(w => w.id === post.id)!.photos.filter(p =>
    p.once && p.exhaustedIn && post.photos.some(photo => photo.id === p.id));
}

function visible(state: State, data: Thread, post: Post, me: string, members: Member[]): Summary {
  const exhausted = expired(state, post);
  const ids = new Set(members.map(m => m.id));
  const hidden = new Set<string>();
  const dated = new Set<string>();
  for (const lock of protect(data, exhausted).locks ?? []) {
    if (lock.readers.includes(me)) continue;
    const restricted = lock.exhausted ? dated : hidden;
    for (const id of lock.comments) restricted.add(id);
  }
  const joinedAt = state.groups.find(group => group.id === data.group)?.people.find(member => member.id === me)?.joinedAt;
  const comments = data.comments.filter(c => ids.has(c.by) && !hidden.has(c.id) &&
    (!dated.has(c.id) || c.by === me || (joinedAt && c.at >= joinedAt)))
    .map(c => c.replyTo && !ids.has(c.replyTo) ? { ...c, replyTo: null } : c);
  const count = comments.length;
  if (post.photos.some(p => p.once && !p.opened && p.by !== me && !exhausted.some(e => e.id === p.id))) return { count };
  return { count, comments, reactions: data.reactions.filter(r => ids.has(r.by)) };
}

export function feedSummaries(state: State, group: string, me: string, ids: Set<string>) {
  const members = membersOf(state, group);
  const pairs = postsIn(state, group, me).filter(post => ids.has(post.id)).map(post => {
    const view = visible(state, thread(state, group, post.id), post, me, members);
    if (view.comments) view.comments = [];
    return [post.id, view] as const;
  });
  return Object.fromEntries(pairs);
}

export class ResponseError extends Error {
  constructor(readonly status: number) { super(); }
}

export function respond(state: State, group: string, workout: string, me: string,
  action: string, body: Record<string, unknown>, at: string, digest: (text: string) => string) {
  const post = postsIn(state, group, me).find(p => p.id === workout);
  if (!post) throw new ResponseError(404);
  const members = membersOf(state, group);
  const previous = thread(state, group, workout);
  const view = visible(state, previous, post, me, members);
  if (action === "read") return { state, view };
  if (action === "delete" && previous.deleted?.some(d => d.note.id === body.id && d.note.by === me && d.until > at))
    return { state, view };
  if (!view.comments && !(action === "delete" && previous.comments.some(c => c.by === me && c.id === body.id)))
    throw new ResponseError(403);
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
      if (replyTo !== null && (typeof replyTo !== "string" || !view.comments?.some(c => c.by === replyTo)))
        throw new ResponseError(400);
      next.comments = [...next.comments, { by: me, at, id, text: text.trim(), replyTo }];
      break;
    }
    case "delete": {
      const note = next.comments.find(c => c.id === id);
      if (!note) throw new ResponseError(404);
      if (note.by !== me) throw new ResponseError(403);
      next.comments = next.comments.filter(c => c !== note);
      next.deleted.push({ note: { ...note, text: "" }, digest: digest(note.text), until: new Date(Date.parse(at) + 30_000).toISOString() });
      break;
    }
    case "restore": {
      const entry = next.deleted.find(d => d.note.id === id);
      if (!entry) throw new ResponseError(404);
      if (entry.note.by !== me) throw new ResponseError(403);
      if (entry.digest && (typeof text !== "string" || digest(text) !== entry.digest)) throw new ResponseError(400);
      const note = entry.digest && typeof text === "string" ? { ...entry.note, text } : entry.note;
      next.deleted = next.deleted.filter(d => d !== entry);
      next.comments = [...next.comments, note].sort((a, b) => a.at.localeCompare(b.at));
      break;
    }
    default: throw new ResponseError(400);
  }
  const responses = [...(state.responses ?? []).filter(r => r !== previous), next];
  return { state: { ...state, responses }, view: visible(state, next, post, me, members) };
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
  // shortcut: the year turns at midnight UTC here, pass the reader's day if that is ever noticed
  const year = new Date().toISOString().slice(0, 4);
  if (!state.people.some(p => p.id === me && p.email?.toLowerCase() === email)) return [];
  return state.groups.flatMap(group => group.deleted ? [] : (group.invitations ?? [])
    .filter(i => i.person === me && i.email === email)
    .map(i => ({
      total: workoutsIn(state, group.id).filter(w => w.date.startsWith(year)).length,
      id: i.id, group: group.name, deferred: !!i.deferred,
      by: historyOf(state, group.id).find(m => m.id === i.by)?.name ?? state.people.find(p => p.id === i.by)?.name ?? "",
      count: group.people.some(m => m.id === (i.claims ?? me)) ? workoutsIn(state, group.id).filter(w => w.people.includes(i.claims ?? me)).length : 0,
    })));
}

export function inbox(state: State, email: string, me: string, deferred?: Record<string, string>) {
  const person = state.people.find(p => p.id === me);
  const read = person?.bellReadAt ?? "";
  const rows: Notice[] = [];
  let unread = 0;
  function add(row: Notice) {
    if (person?.muted?.includes(row.group)) return;
    if (row.unread) unread++;
    if (deferred) rows.push(row);
  }
  const memberships = groupsOf(state, email);
  const groups = memberships.flatMap(group => {
    const { id, name } = group;
    const joinedAt = group.people.find(m => m.id === me)?.joinedAt;
    const isUnread = (at: string, last = read) => last ? at > last : !joinedAt || at >= joinedAt;
    const members = membersOf(state, id);
    const threads = new Map(state.responses?.filter(r => r.group === id).map(r => [r.workout, r]));
    for (const post of threads.size ? postsIn(state, id, me) : []) {
      const data = threads.get(post.id);
      if (!data) continue;
      const base = { group: id, post };
      const view = visible(state, data, post, me, members);
      const key = JSON.stringify([id, post.id]);
      const last = person?.bellDeferred?.[key] ?? read;
      if (deferred && !view.comments && (data.comments.length || data.reactions.length)) deferred[key] = last;
      if (post.people.includes(me)) {
        const tag = data.tags?.find(t => t.to === me);
        if (tag && tag.by !== me && members.some(m => m.id === tag.by))
          add({ ...base, kind: "tag", unread: isUnread(tag.at), by: tag.by, at: tag.at });
        const others = view.reactions?.filter(r => r.by !== me).sort((a, b) => b.at.localeCompare(a.at));
        if (others?.length) add({ ...base, ...others[0], kind: "reaction", unread: isUnread(others[0].at, last), more: others.length - 1 });
      }
      for (const { by, at, replyTo, id, text } of view.comments ?? []) {
        if (by === me || (replyTo !== me && !post.people.includes(me))) continue;
        add({ ...base, by, at, unread: isUnread(at, last), kind: replyTo === me ? "reply" : "comment", note: { id, text } });
      }
    }
    if (!deferred) return [];
    return { id, name, members, history: historyOf(state, id), types: typesIn(state, group) };
  });
  const corrections = state.people.flatMap(p => {
    const c = p.correction;
    if (!c || !canUndoEmail(c.at)) return [];
    const group = memberships.find(g => g.id === c.group);
    const target = group && membersOf(state, group.id).find(m => m.id === p.id);
    if (!group || !target || (p.id !== me && !group.admins.includes(me))) return [];
    const actor = historyOf(state, group.id).find(m => m.id === c.by);
    if (!actor) return [];
    const by = actor.name;
    return [{ id: c.id, at: c.at, by, who: target.name, mine: me === p.id,
      email: me === p.id ? p.email : undefined, undo: true }];
  });
  const invitations = invitationsFor(state, email, me);
  const entries = memberships.flatMap(group => {
    if (!group.admins.includes(me)) return [];
    const history = groups.find(g => g.id === group.id)?.history;
    return (group.entries ?? []).filter(e => (e.by ?? group.admins[0]) === me).map(e => ({
      id: e.id, group: group.id, who: history?.find(m => m.id === e.person)?.name,
      at: e.at, unread: e.at > read,
    }));
  });
  unread += entries.filter(e => e.unread).length;
  unread += corrections.filter(c => c.at > read).length;
  return { invitations, entries, corrections, rows: rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50), groups, read, unread };
}

function privatePhotos(state: State, group: string, workout?: Workout) {
  if (!workout?.shares.some(s => s.group === group)) return [];
  const members = state.groups.find(g => g.id === group)?.people;
  return workout.photos.filter(p => p.once && members?.some(m => m.id === p.by));
}

export function syncResponses(before: State, after: State, actor?: string, at?: string): State {
  const clean = pruneResponses(after);
  const previous = new Map(before.workouts.map(w => [w.id, w]));
  const responses = new Set(clean.responses);
  let changed = false;
  for (const w of after.workouts) {
    const old = previous.get(w.id);
    if (old === w && before.groups === after.groups) continue;
    const groups = new Set(w.shares.map(s => s.group));
    for (const share of old?.shares ?? []) groups.add(share.group);
    for (const group of groups) {
      const existed = old?.shares.some(s => s.group === group);
      const shared = w.shares.some(s => s.group === group);
      const prior = old && existed ? old.people : [];
      const past = privatePhotos(before, group, old);
      const current = privatePhotos(after, group, w);
      const removed = past.filter(p => !current.some(n => n.id === p.id) &&
        !w.photos.some(n => n.id === p.id && !n.once));
      if (!removed.length && current.length === past.length && prior.length === w.people.length &&
        prior.every(id => w.people.includes(id))) continue;
      const data = thread(clean, group, w.id);
      if ((!old && responses.has(data)) || (!shared && !responses.has(data))) continue;
      const tags = (data.tags ?? []).filter(t => w.people.includes(t.to));
      if (actor && at && shared && (!old || existed)) {
        for (const to of w.people) {
          if (!prior.includes(to) && to !== actor) tags.push({ to, by: actor, at });
        }
      }
      const locks = data.locks?.filter(lock => !w.photos.some(p => p.id === lock.photo &&
        (!p.once || (!p.exhaustedIn && current.includes(p)))));
      responses.delete(data);
      responses.add(protect({ ...data, tags, locks }, removed));
      changed = true;
    }
  }
  return changed ? { ...clean, responses: [...responses] } : clean;
}
