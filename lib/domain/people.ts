import type { PrivateState } from "@/app/api/groups/[group]/workouts/undo";
import type { Workout } from "./types";

export function assignEmail(state: PrivateState, personId: string, address: string): PrivateState {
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
  const attachments = (workout: Pick<Workout, "photos" | "notes">) => ({
    photos: workout.photos.map((photo) => ({
      ...photo,
      by: replace(photo.by),
      seenBy: unique(photo.seenBy),
    })),
    notes: workout.notes.map((note) => ({ ...note, by: replace(note.by) })),
  });
  const authors = (workout: Pick<Workout, "shares" | "createdBy">) => ({
    createdBy: replace(workout.createdBy),
    shares: workout.shares.map(share => ({ ...share, by: replace(share.by) })),
  });
  const workouts = state.workouts.map(workout => ({
    ...workout, ...authors(workout), ...attachments(workout), people: unique(workout.people),
  }));
  const departures = state.departures?.map(entry => ({
    ...entry, ...attachments(entry), by: replace(entry.by),
    solo: entry.solo && { ...entry.solo, ...authors(entry.solo) },
  }));
  return { ...state, people, groups, workouts, departures };
}
