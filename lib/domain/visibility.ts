import type { Group, Member, Photo, State, Workout } from "./types";

export function currentMembers(group: Group) {
  return group.deleted ? [] : group.people.filter(person => !person.left);
}

export function leftGroup(group: Group | undefined, id?: string) {
  return !!id && !!group && group.people.some(m => m.id === id && (m.left || group.deleted));
}

export function groupsOf(state: State, email: string) {
  const address = email.toLowerCase();
  const person = state.people.find((profile) => profile.email?.toLowerCase() === address);
  if (!person) return [];
  return state.groups.filter((group) => currentMembers(group).some((member) => member.id === person.id));
}

export function hasInvitation(state: State, email: string) {
  const person = state.people.find(p => p.email?.toLowerCase() === email);
  return state.groups.some(g => !g.deleted && g.invitations?.some(i => i.person === person?.id && i.email === email));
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
  const members = group.people.flatMap(person => {
    const { id } = person;
    const profile = profiles.get(id);
    if (!profile) return [];
    const member = { ...person, name: profile.name ?? person.name, photo: profile.photo, joined: profile.joined };
    delete member.joinedAt;
    delete member.accepted;
    return [member];
  });
  const names = new Map<string, string[]>();
  for (const member of members) {
    if (!profiles.get(member.id)?.name) continue;
    const ids = names.get(member.name) ?? [];
    ids.push(member.id);
    names.set(member.name, ids);
  }
  for (const member of members) {
    const ids = names.get(member.name);
    if (ids && ids.length > 1 && ids.includes(member.id))
      member.name += " · " + String(ids.indexOf(member.id) + 1).padStart(2, "0");
  }
  return history ? members : members.filter(member => !member.left);
}

function project(group: Group, workout: Workout): Workout | undefined {
  if (group.deleted) return;
  const share = workout.shares.find(s => s.group === group.id);
  if (!share) return;
  const members = new Set(group.people.filter(p =>
    !p.left || !p.leftAt || (share.sharedAt ?? workout.createdAt) <= p.leftAt).map(p => p.id));
  const frozen = new Map(share.frozen?.map(entry => [entry.by, entry]));
  const history = (by: string) => {
    const member = group.people.find(p => p.id === by);
    if (!member?.left) return;
    const entry = frozen.get(by);
    if (entry) return entry.leftAt === member.leftAt ? entry : undefined;
    const old = share.history;
    if (old) return { present: old.people.includes(by), photos: old.photos, note: old.notes.includes(by) };
  };
  const people = workout.people.filter(id => members.has(id) && history(id)?.present !== false);
  if (!people.length) return;
  const hidden = new Set(workout.photos
    .filter(photo => photo.exhaustedIn && !photo.exhaustedIn.includes(group.id))
    .map(photo => photo.by));
  return {
    ...workout,
    people,
    notes: workout.notes.filter(n => people.includes(n.by) && !hidden.has(n.by) && history(n.by)?.note !== false),
    createdBy: members.has(workout.createdBy) ? workout.createdBy : "",
    shares: [{ group: group.id, by: members.has(share.by) ? share.by : "" }],
    photos: workout.photos
      .filter(p => people.includes(p.by) && !hidden.has(p.by) && history(p.by)?.photos.includes(p.id) !== false)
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

export function preserveHistory(state: State, before: Workout, after: Workout): Workout {
  const shares = after.shares.map(share => {
    if (!before.shares.some(s => s.group === share.group)) return share;
    const group = state.groups.find(g => g.id === share.group);
    if (!group || group.deleted) return share;
    const former = group.people.filter(p => p.left && after.people.includes(p.id));
    if (!former.length) return share;
    const previous = project(group, before);
    const frozen = new Map(share.frozen?.map(entry => [entry.by, entry]));
    for (const { id: by, leftAt } of former) {
      const photos = previous?.photos.filter(p => p.by === by) ?? [];
      const note = previous?.notes.find(n => n.by === by);
      const lostPrivatePhoto = photos.some(p => p.once && !after.photos.some(next => next.id === p.id));
      frozen.set(by, {
        by, leftAt, present: !!previous?.people.includes(by),
        photos: photos.map(p => p.id),
        note: !!note && !lostPrivatePhoto && after.notes.some(n => n.by === by && n.text === note.text),
      });
    }
    return { ...share, frozen: [...frozen.values()] };
  });
  return { ...after, shares };
}
