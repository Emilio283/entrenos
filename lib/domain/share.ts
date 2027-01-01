import { namesOf } from "../text/names";
import { text } from "../text";
import { annualRanking } from "./gallery";
import { postsIn } from "./posts";
import { typeName, typesIn } from "./group-types";
import type { Language, MessageStyle, State } from "./types";
import { groupsOf, membersOf, workoutsIn } from "./visibility";
import { shareWorkout, unshareWorkout } from "./workouts";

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

export function destinations(state: State, source: string, id: string, me: string) {
  const post = participant(state, source, id, me);
  return state.groups.filter(group => group.people.some(p => p.id === me))
    .map(({ id: group, name, people }) => {
      const posts = postsIn(state, group, me);
      const viewer = membersOf(state, group).filter(member => member.id === me);
      const [row] = annualRanking(viewer, posts, post.date.slice(0, 4));
      const others = people.filter(p => p.id !== me && post.people.includes(p.id));
      return {
        id: group, name, others: others.map(p => p.name),
        shared: posts.some(p => p.id === id), count: row?.count ?? 0,
      };
    });
}

export function changeShare(state: State, source: string, id: string, me: string, target: string, on: boolean) {
  const rows = destinations(state, source, id, me);
  const row = rows.find(r => r.id === target);
  if (!row) throw new ShareError();
  if (row.shared === on) return state;
  if (!on && !rows.some(r => r.shared && r.id !== target)) throw new ShareError();
  const workouts = on
    ? shareWorkout(state.workouts, id, { group: target, by: me })
    : unshareWorkout(state.workouts, id, target);
  return { ...state, workouts };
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
      ? person.messages[group.id] : { line: "", list: true, photo: true },
    ...messageParts(state, group.id, id, me, language),
  }));
}

export function saveStyle(state: State, group: string, id: string, me: string, style: MessageStyle) {
  participant(state, group, id, me);
  const saved = { line: limitLine(style.line), list: style.list, photo: style.photo };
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
