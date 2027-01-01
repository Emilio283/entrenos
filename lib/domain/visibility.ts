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
    return [{ ...person, photo: profile.photo, joined: profile.joined }];
  });
}

function project(group: Group, workout: Workout): Workout | undefined {
  if (group.deleted) return;
  const share = workout.shares.find(s => s.group === group.id);
  if (!share) return;
  const members = new Set(group.people.filter(p =>
    !p.left || !p.leftAt || (share.sharedAt ?? workout.createdAt) <= p.leftAt).map(p => p.id));
  const history = share.history;
  const people = workout.people.filter(id => members.has(id) && (!history || history.people.includes(id)));
  if (!people.length) return;
  const hidden = new Set(workout.photos
    .filter(photo => photo.exhaustedIn && !photo.exhaustedIn.includes(group.id))
    .map(photo => photo.by));
  return {
    ...workout,
    people,
    notes: workout.notes.filter(n => people.includes(n.by) && !hidden.has(n.by) && (!history || history.notes.includes(n.by))),
    createdBy: members.has(workout.createdBy) ? workout.createdBy : "",
    shares: [{ group: group.id, by: members.has(share.by) ? share.by : "" }],
    photos: workout.photos
      .filter(p => people.includes(p.by) && !hidden.has(p.by) && (!history || history.photos.includes(p.id)))
      .map(p => ({ ...p, seenBy: p.seenBy.filter(id => members.has(id)) })),
  };
}

export function audienceOf(state: State, workout: Workout, photo: Photo): string[] {
  const ids = state.groups
    .filter(group => project(group, workout)?.photos.some(p => p.id === photo.id))
    .flatMap(group => currentMembers(group).map(person => person.id));
  return [...new Set(ids)];
}

export function workoutsIn(state: State, groupId: string): Workout[] {
  const group = state.groups.find(g => g.id === groupId);
  return group ? state.workouts.flatMap(w => project(group, w) ?? []) : [];
}

export function preserveHistory(state: State, before: Workout, after: Workout, origin: string,
  localPeople: string[]): Workout {
  const shares = after.shares.map(share => {
    if (!before.shares.some(s => s.group === share.group) || (share.group === origin && !share.history)) return share;
    const group = state.groups.find(g => g.id === share.group);
    if (!group || group.deleted || (!share.history && !group.people.some(p =>
      p.left && (before.people.includes(p.id) || after.people.includes(p.id))))) return share;
    const previous = project(group, before);
    const local = share.group === origin;
    const privateNote = (by: string) => previous?.photos.some(p =>
      p.by === by && p.once && !after.photos.some(next => next.id === p.id));
    const history = {
      people: after.people.filter(id => previous?.people.includes(id) || (local && localPeople.includes(id))),
      photos: after.photos.filter(p => previous?.photos.some(old => old.id === p.id) ||
        (local && !before.photos.some(old => old.id === p.id))).map(p => p.id),
      notes: after.notes.filter(n => {
        if (local && !before.notes.some(old => old.by === n.by && old.text === n.text)) return true;
        return !privateNote(n.by) && previous?.notes.some(old => old.by === n.by && old.text === n.text);
      }).map(n => n.by),
    };
    return { ...share, history };
  });
  return { ...after, shares };
}
