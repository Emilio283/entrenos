import type { Group, Member, Photo, State, Workout } from "./types";

export function currentMembers(group: Group) {
  return group.deleted ? [] : group.people.filter(person => !person.left);
}

export function groupsOf(state: State, email: string) {
  const address = email.toLowerCase();
  const person = state.people.find((profile) => profile.email?.toLowerCase() === address);
  if (!person) return [];
  return state.groups.filter((group) => currentMembers(group).some((member) => member.id === person.id));
}

export function sharedGroups(state: State, email: string, id: string) {
  return groupsOf(state, email).filter(g => currentMembers(g).some(m => m.id === id))
    .map(({ id, name }) => ({ id, name }));
}

export function membersOf(state: State, groupId: string) {
  return profilesIn(state, groupId, false);
}

export function historyOf(state: State, groupId: string) {
  return profilesIn(state, groupId, true);
}

function profilesIn(state: State, groupId: string, history: boolean): Member[] {
  const group = state.groups.find((group) => group.id === groupId);
  if (!group || group.deleted) return [];
  const profiles = new Map(state.people.map((person) => [person.id, person]));
  return (history ? group.people : currentMembers(group)).flatMap(person => {
    const { id } = person;
    const profile = profiles.get(id);
    if (!profile) return [];
    return [{ ...person, name: profile.name ?? person.name, photo: profile.photo, joined: profile.joined }];
  });
}

export function audienceOf(state: State, workout: Workout, photo: Photo): string[] {
  const shared = new Set(workout.shares.map((share) => share.group));
  const ids = state.groups
    .filter(group => shared.has(group.id) && group.people.some(person => person.id === photo.by))
    .flatMap(group => currentMembers(group).map(person => person.id));
  return [...new Set(ids)];
}

export function workoutsIn(state: State, groupId: string): Workout[] {
  const group = state.groups.find((group) => group.id === groupId);
  if (!group || group.deleted) return [];
  const members = new Set(group.people.map((person) => person.id));
  const visible = (id: string) => members.has(id);
  const author = (id: string) => visible(id) ? id : "";
  return state.workouts.flatMap((workout) => {
    const share = workout.shares.find((share) => share.group === groupId);
    if (!share) return [];
    const people = workout.people.filter(visible);
    if (!people.length) return [];
    return [{
      ...workout,
      people,
      notes: workout.notes.filter(note => people.includes(note.by)),
      createdBy: author(workout.createdBy),
      shares: [{ group: groupId, by: author(share.by) }],
      photos: workout.photos
        .filter((photo) => visible(photo.by))
        .map((photo) => ({ ...photo, seenBy: photo.seenBy.filter(visible) })),
    }];
  });
}
