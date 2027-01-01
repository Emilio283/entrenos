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
    messages: { ...target.messages, ...previous?.messages },
  };
  const people = state.people
    .filter((person) => person.id !== previous?.id)
    .map((person) => (person.id === personId ? profile : person));
  if (!previous) return { ...state, people };

  const replace = (id: string) => (id === previous.id ? personId : id);
  const unique = (ids: string[]) => [...new Set(ids.map(replace))];
  const groups = state.groups.map((group) => {
    const hasTarget = group.people.some((member) => member.id === personId);
    const members = group.people
      .filter((member) => !hasTarget || member.id !== previous.id)
      .map(({ id, name }) => ({ id: replace(id), name }));
    return { ...group, people: members, admins: unique(group.admins) };
  });
  const workouts = state.workouts.map((workout) => ({
    ...workout,
    createdBy: replace(workout.createdBy),
    people: unique(workout.people),
    photos: workout.photos.map((photo) => ({
      ...photo,
      by: replace(photo.by),
      seenBy: unique(photo.seenBy),
    })),
    notes: workout.notes.map((note) => ({ ...note, by: replace(note.by) })),
    shares: workout.shares.map((share) => ({ ...share, by: replace(share.by) })),
  }));
  return { people, groups, workouts };
}
