import type { Thread, Note } from "./responses";
import type { State } from "./types";

export function assignEmail(state: State, personId: string, address: string): State {
  const email = address.trim().toLowerCase();
  const target = state.people.find((person) => person.id === personId);
  if (!target) throw new Error("Unknown person");
  const previous = state.people.find(
    (person) => person.id !== personId && person.email?.toLowerCase() === email,
  );
  if (previous && target.email) throw new Error("Email belongs to someone else");
  const profile = {
    ...target,
    email,
    joined: target.joined || !!previous?.joined,
    photo: previous?.photo ?? target.photo,
    language: previous?.language ?? target.language,
    theme: previous?.theme ?? target.theme,
    bellDeferred: previous?.bellDeferred ?? target.bellDeferred,
    bellReadAt: previous?.bellReadAt ?? target.bellReadAt,
    messages: { ...target.messages, ...previous?.messages },
  };
  const people = state.people
    .filter((person) => person.id !== previous?.id)
    .map((person) => (person.id === personId ? profile : person));
  if (!previous) return { ...state, people };

  const replace = (id: string) => (id === previous.id ? personId : id);
  const unique = (ids: string[]) => [...new Set(ids.map(replace))];
  const groups = state.groups.map((group) => {
    const target = group.people.find(member => member.id === personId);
    const source = group.people.find(member => member.id === previous.id);
    const members = group.people
      .filter((member) => !target || member.id !== previous.id)
      .map(member => member === target && member.left && source && !source.left
        ? { id: personId, name: source.name } : { ...member, id: replace(member.id) });
    return { ...group, people: members, admins: unique(group.admins) };
  });
  const by = <T extends { by: string }>(item: T) => ({ ...item, by: replace(item.by) });
  function contributions(item: Pick<State["workouts"][number], "photos" | "notes">) {
    return {
      photos: item.photos.map(photo => ({ ...by(photo), seenBy: unique(photo.seenBy) })),
      notes: item.notes.map(by),
    };
  }
  const workouts = state.workouts.map(workout => ({
    ...workout, ...contributions(workout),
    createdBy: replace(workout.createdBy),
    people: unique(workout.people),
    shares: workout.shares.map(by),
  }));
  function remapNote(note: Note) {
    return { ...note, by: replace(note.by), replyTo: note.replyTo && replace(note.replyTo) };
  }
  function remapThread(thread: Thread): Thread {
    const reactions = new Map<string, Thread["reactions"][number]>();
    for (const reaction of thread.reactions) {
      const by = replace(reaction.by);
      if (!reactions.has(by) || reactions.get(by)!.at < reaction.at)
        reactions.set(by, { ...reaction, by });
    }
    return {
      ...thread,
      reactions: [...reactions.values()],
      comments: thread.comments.map(remapNote),
      deleted: thread.deleted?.map(d => ({ ...d, note: remapNote(d.note) })),
      tags: thread.tags?.map(t => ({ ...t, by: replace(t.by), to: replace(t.to) })),
      locks: thread.locks?.map(lock => ({ ...lock, readers: unique(lock.readers) })),
    };
  }
  const departures = state.departures?.map(entry => ({
    ...by(entry), ...contributions(entry),
    responses: entry.responses?.map(remapThread),
    solo: entry.solo && {
      ...entry.solo, createdBy: replace(entry.solo.createdBy), shares: entry.solo.shares.map(by),
    },
  }));
  return { ...state, people, groups, workouts, departures, responses: state.responses?.map(remapThread) };
}
