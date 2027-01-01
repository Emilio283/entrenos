import type { Member, Photo, State, Workout } from "./types";

export function groupsOf(state: State, email: string) {
  const address = email.toLowerCase();
  const person = state.people.find((profile) => profile.email?.toLowerCase() === address);
  if (!person) return [];
  return state.groups.filter((group) => group.people.some((member) => member.id === person.id));
}

export function membersOf(state: State, groupId: string): Member[] {
  const group = state.groups.find((group) => group.id === groupId);
  if (!group) return [];
  const profiles = new Map(state.people.map((person) => [person.id, person]));
  return group.people.flatMap(({ id, name }) => {
    const profile = profiles.get(id);
    if (!profile) return [];
    return [{ id, name, photo: profile.photo, joined: profile.joined }];
  });
}

export function audienceOf(state: State, workout: Workout, photo: Photo): string[] {
  const shared = new Set(workout.shares.map((share) => share.group));
  const ids = state.groups
    .filter((group) => shared.has(group.id))
    .map((group) => group.people.map((person) => person.id))
    .filter((members) => members.includes(photo.by))
    .flat();
  return [...new Set(ids)];
}

export function workoutsIn(state: State, groupId: string): Workout[] {
  const group = state.groups.find((group) => group.id === groupId);
  if (!group) return [];
  const members = new Set(group.people.map((person) => person.id));
  const visible = (id: string) => members.has(id);
  const author = (id: string) => visible(id) ? id : "";
  return state.workouts.flatMap((workout) => {
    const share = workout.shares.find((share) => share.group === groupId);
    if (!share) return [];
    const people = workout.people.filter(visible);
    if (!people.length) return [];
    const hidden = new Set(workout.photos
      .filter(photo => photo.exhaustedIn && !photo.exhaustedIn.includes(groupId))
      .map(photo => photo.by));
    return [{
      ...workout,
      people,
      notes: workout.notes.filter(note => people.includes(note.by) && !hidden.has(note.by)),
      createdBy: author(workout.createdBy),
      shares: [{ group: groupId, by: author(share.by) }],
      photos: workout.photos
        .filter(photo => visible(photo.by) && !hidden.has(photo.by))
        .map((photo) => ({ ...photo, seenBy: photo.seenBy.filter(visible) })),
    }];
  });
}
