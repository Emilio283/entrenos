import { namesOf } from "../text/names";
import { text } from "../text";
import { annualRanking } from "./gallery";
import { postsIn } from "./posts";
import { typeName, typesIn } from "./group-types";
import type { Language, MessageStyle, State, Workout } from "./types";
import { audienceOf, currentMembers, groupsOf, membersOf, workoutsIn } from "./visibility";
import { markExhausted, shareWorkout, unshareWorkout } from "./workouts";

export function postGroup(state: State, email: string, id: string) {
  return groupsOf(state, email).find(group =>
    workoutsIn(state, group.id).some(post => post.id === id)
  )?.id;
}

export class ShareError extends Error {}

function participant(state: State, source: string, id: string, me: string) {
  const post = workoutsIn(state, source).find(post => post.id === id);
  if (!post?.people.includes(me)) throw new ShareError();
  return post;
}

function shareGroups(state: State, me: string) {
  return state.groups.filter(group => currentMembers(group).some(person => person.id === me));
}

function requiredGroups(state: State, workout: Workout, available: Set<string>) {
  const shared = new Set(workout.shares.map(s => s.group));
  const groups = state.groups.filter(g => shared.has(g.id) || available.has(g.id))
    .map(g => ({ id: g.id, members: new Set(currentMembers(g).map(p => p.id)) }));
  return workout.people.flatMap(person => {
    const ids = groups.filter(g => g.members.has(person)).map(g => g.id);
    if (!ids.some(id => shared.has(id)) || ids.some(id => !available.has(id))) return [];
    return [ids];
  });
}

export function keepsAccess(required: string[][], shared: Set<string>) {
  return required.every(ids => ids.some(id => shared.has(id)));
}

export function destinations(state: State, source: string, id: string, me: string) {
  const post = participant(state, source, id, me);
  const workout = state.workouts.find(w => w.id === id)!;
  const participants = workout.people;
  const groups = shareGroups(state, me);
  const required = requiredGroups(state, workout, new Set(groups.map(g => g.id)));
  const origin = groups.find(group => group.id === source);
  if (!origin) throw new ShareError();
  const names = new Map(currentMembers(origin).filter(p => p.id !== me && participants.includes(p.id))
    .map(p => [p.id, p.name]));
  return groups
    .map(destination => {
      const { id: group, name } = destination;
      const posts = postsIn(state, group, me);
      const members = membersOf(state, group);
      const viewer = members.filter(member => member.id === me);
      const [row] = annualRanking(viewer, posts, post.date.slice(0, 4));
      const people = members.filter(p => participants.includes(p.id));
      const others = people.filter(p => p.id !== me);
      return {
        required: required.filter(ids => ids.includes(group)),
        people: group === source ? people : [],
        id: group, name, others: others.map(p => p.name),
        showNames: others.length > 0 && (names.size !== others.length || others.some(p => names.get(p.id) !== p.name)),
        shared: posts.some(p => p.id === id), count: row?.count ?? 0,
      };
    });
}

export function changeShare(state: State, source: string, id: string, me: string, target: string, on: boolean) {
  return changeShares(state, source, id, me, { [target]: on });
}

export function changeShares(state: State, source: string, id: string, me: string, changes: Record<string, boolean>) {
  const post = participant(state, source, id, me);
  const groups = new Set(shareGroups(state, me).map(g => g.id));
  const entries = Object.entries(changes);
  if (entries.some(([group]) => !groups.has(group))) throw new ShareError();
  let workouts = state.workouts;
  const original = workouts.find(w => w.id === id)!;
  if (entries.some(([group, on]) => on && !original.shares.some(s => s.group === group))) {
    const photos = original.photos.map(photo => photo.once && !photo.exhaustedIn && photo.seenBy.length
      ? markExhausted(photo, original, audienceOf(state, original, photo)) : photo);
    if (photos.some((photo, i) => photo !== original.photos[i])) {
      workouts = workouts.map(w => w === original ? { ...w, photos } : w);
    }
  }
  for (const [group, on] of entries) {
    if (on) workouts = shareWorkout(workouts, post.id, { group, by: me });
  }
  for (const [group, on] of entries) {
    if (!on) workouts = unshareWorkout(workouts, post.id, group);
  }
  if (entries.some(([, on]) => !on)) {
    const shared = new Set(workouts.find(w => w.id === id)?.shares.map(s => s.group));
    if (!keepsAccess(requiredGroups(state, original, groups), shared)) throw new ShareError();
  }
  return workouts === state.workouts ? state : { ...state, workouts };
}

export function receipt({ source, rows }: { source: string; rows: ReturnType<typeof destinations> }) {
  return rows.find(row => row.id === source && row.shared);
}

export function message(
  state: State, group: string, id: string, me: string, language: Language, link: string,
  options: Partial<MessageStyle> & { sentence?: string } = {},
) {
  const parts = messageParts(state, group, id, me, language);
  return {
    text: formatMessage(parts, link, { line: parts.line, ...options }),
    photo: options.photo === false ? undefined : parts.photo,
  };
}

function messageParts(state: State, group: string, id: string, me: string, language: Language) {
  const post = participant(state, group, id, me);
  const members = membersOf(state, group);
  const author = members.find(p => p.id === me);
  const destination = state.groups.find(item => item.id === group);
  if (!author || !destination) throw new ShareError();
  const others = members.filter(p => p.id !== me && post.people.includes(p.id));
  const t = text[language];
  const sentence = t.share.sentence(
    author.name, typeName(post.type, typesIn(state, destination), t.types),
    namesOf(others, language),
  );
  const long = members.length > 5;
  const number = new Intl.NumberFormat(language);
  const list = annualRanking(members, postsIn(state, group, me), post.date.slice(0, 4))
    .map(({ person, count, place }) =>
      (long ? number.format(place)+". " : "")+person.name+" "+number.format(count))
    .join(long ? "\n" : " · ");
  const photo = post.photos.find(p => p.by === me);
  const saved = state.people.find(p => p.id === me)?.messages[group]?.line ?? "";
  const note = photo?.once ? undefined : post.notes.find(n => n.by === me)?.text;
  return { sentence, list, photo: photo?.once ? undefined : photo?.id, line: photo?.once ? "" : note ?? saved, once: !!photo?.once, fromNote: !!note };
}

const defaults = { line: "", list: true, photo: true };

export function messageGroups(state: State, source: string, id: string, me: string, language: Language) {
  const person = state.people.find(p => p.id === me);
  if (!person?.email) throw new ShareError();
  const groups = groupsOf(state, person.email)
    .filter(g => workoutsIn(state, g.id).some(w => w.id === id && w.people.includes(me)))
    .sort((a, b) => Number(b.id === source) - Number(a.id === source));
  if (!groups.length) throw new ShareError();
  return groups.map(group => ({
    id: group.id, name: group.name,
    style: Object.hasOwn(person.messages, group.id)
      ? person.messages[group.id] : defaults,
    ...messageParts(state, group.id, id, me, language),
  }));
}

export function saveStyle(state: State, group: string, id: string, me: string, style: Partial<MessageStyle>) {
  participant(state, group, id, me);
  const { messages } = state.people.find(p => p.id === me)!;
  const previous = Object.hasOwn(messages, group) ? messages[group] : defaults;
  const saved = {
    line: style.line === undefined ? previous.line : limitLine(style.line),
    list: style.list ?? previous.list, photo: style.photo ?? previous.photo,
  };
  return { ...state, people: state.people.map(p => p.id !== me ? p : {
    ...p, messages: { ...p.messages, [group]: saved },
  }) };
}

export function limitLine(line: string) {
  return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(line), part => part.segment).slice(0, 280).join("");
}

export function formatMessage(
  parts: { sentence: string; list: string }, link: string,
  options: { sentence?: string; line?: string; list?: boolean },
) {
  return [
    options.sentence?.trim() || parts.sentence,
    limitLine(options.line ?? "").trim(),
    options.list === false ? "" : parts.list,
    link,
  ].filter(Boolean).join("\n");
}
