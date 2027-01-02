import type { Member, Photo, Share, Workout, WorkoutType } from "./types";

type Counted = Pick<Workout, "people" | "type">;

export function countFor(workouts: Counted[], id: string, type?: WorkoutType) {
  return workouts.filter(
    (workout) => workout.people.includes(id) && (!type || workout.type === type),
  ).length;
}

export function ranking(members: Member[], workouts: Counted[], type?: WorkoutType) {
  const rows = members
    .map((person) => ({ person, count: countFor(workouts, person.id, type), place: 0 }))
    .sort((a, b) => Number(!!a.person.left) - Number(!!b.person.left) || b.count - a.count);
  rows.forEach((row, i) => {
    row.place = rows[i - 1]?.count === row.count && rows[i - 1].person.left === row.person.left ? rows[i - 1].place : i + 1;
  });
  return rows;
}

export function sameDayMatch(workouts: Workout[], id: string, date: string) {
  return workouts.find((workout) => workout.date === date && workout.people.includes(id)) ?? null;
}

export function logWorkout(workouts: Workout[], draft: Workout) {
  if (workouts.some((workout) => workout.id === draft.id)) return workouts;
  return [...workouts, { ...draft, people: [...new Set(draft.people)] }];
}

function modify(workouts: Workout[], id: string, change: (workout: Workout) => Workout | null) {
  const index = workouts.findIndex((workout) => workout.id === id);
  if (index < 0) return workouts;
  const next = change(workouts[index]);
  if (next === workouts[index]) return workouts;
  const result = workouts.slice();
  if (next) result[index] = next;
  else result.splice(index, 1);
  return result;
}

export function joinWorkout(
  workouts: Workout[],
  id: string,
  people: string[],
  photo?: Photo,
  share?: Share,
) {
  return modify(workouts, id, (workout) => {
    const members = [...new Set([...workout.people, ...people])];
    const addPhoto = photo && !workout.photos.some((item) => item.id === photo.id);
    const addShare = share && !workout.shares.some((item) => item.group === share.group);
    if (members.length === workout.people.length && !addPhoto && !addShare) return workout;
    return {
      ...workout,
      people: members,
      photos: addPhoto ? [...workout.photos, photo] : workout.photos,
      shares: addShare ? [...workout.shares, share] : workout.shares,
    };
  });
}

export function shareWorkout(workouts: Workout[], id: string, share: Share) {
  return joinWorkout(workouts, id, [], undefined, { ...share, sharedAt: new Date().toISOString() });
}

export function unshareWorkout(workouts: Workout[], id: string, groupId: string) {
  return modify(workouts, id, (workout) => {
    const shares = workout.shares.filter((share) => share.group !== groupId);
    if (shares.length === workout.shares.length) return workout;
    return shares.length ? { ...workout, shares } : null;
  });
}

export function leaveWorkout(workouts: Workout[], id: string, personId: string) {
  return modify(workouts, id, (workout) => {
    if (!workout.people.includes(personId)) return workout;
    const people = workout.people.filter((member) => member !== personId);
    if (!people.length) return null;
    const photos = workout.photos.filter((photo) => photo.by !== personId);
    const notes = workout.notes.filter((note) => note.by !== personId);
    return { ...workout, people, photos, notes };
  });
}

export function markExhausted(photo: Photo, workout: Workout, audience: string[]): Photo {
  if (!photo.once || photo.exhaustedIn || !photo.seenBy.length ||
    audience.some(id => id !== photo.by && !photo.seenBy.includes(id))) return photo;
  return { ...photo, exhaustedIn: workout.shares.map(s => s.group) };
}

export function openOnce(workouts: Workout[], photoId: string, personId: string, audience: string[]) {
  const workout = workouts.find((workout) => workout.photos.some((photo) => photo.id === photoId));
  const photo = workout?.photos.find((candidate) => candidate.id === photoId);
  if (
    !audience.includes(personId) ||
    !workout ||
    !photo?.once || photo.exhaustedIn ||
    photo.seenBy.includes(personId)
  ) {
    return { workouts, allowed: false, exhausted: false };
  }
  if (photo.by === personId) {
    const allowed = !photo.seenBy.length || audience.some(id => id !== personId && !photo.seenBy.includes(id));
    return { workouts, allowed, exhausted: false };
  }
  const seenBy = [...photo.seenBy, personId];
  const opened = markExhausted({ ...photo, seenBy }, workout, audience);
  const photos = workout.photos.map(item => item === photo ? opened : item);
  return {
    workouts: modify(workouts, workout.id, (workout) => ({ ...workout, photos })),
    allowed: true,
    exhausted: !!opened.exhaustedIn,
  };
}

export function ownsWorkout(workout: Pick<Workout, "createdBy" | "people">, by: string) {
  return workout.createdBy === by && workout.people.includes(by);
}

type Edit = { type?: WorkoutType; add?: string[]; remove?: string[]; photo?: Photo | null; once?: boolean };

export function privacyLocked(photo: Photo) {
  return photo.seenBy.some(id => id !== photo.by);
}

export function editWorkout(workouts: Workout[], id: string, authorId: string, changes: Edit) {
  return modify(workouts, id, (workout) => {
    if (!ownsWorkout(workout, authorId)) throw new Error("forbidden");
    const kept = workout.people.filter(id => id === authorId || !changes.remove?.includes(id));
    const people = [...new Set([...kept, ...changes.add ?? []])];
    const photos = workout.photos.flatMap((photo) => {
      if (!people.includes(photo.by)) return [];
      if (photo.by !== authorId) return [photo];
      if (changes.photo !== undefined) return [];
      if (changes.once === undefined || changes.once === photo.once) return [photo];
      if (privacyLocked(photo)) throw new Error("seen");
      return [{ ...photo, once: changes.once }];
    });
    if (changes.photo) {
      const previous = workout.photos.find(photo => photo.by === authorId);
      photos.push({ ...changes.photo, once: changes.once ?? previous?.once ?? changes.photo.once });
    }
    const notes = workout.notes.filter(note => people.includes(note.by));
    return { ...workout, people, photos, notes, type: changes.type ?? workout.type };
  });
}

export function setNote(workouts: Workout[], id: string, by: string, text: string) {
  return modify(workouts, id, workout => {
    if (!workout.people.includes(by)) throw new Error("forbidden");
    if ((workout.notes.find(note => note.by === by)?.text ?? "") === text) return workout;
    const notes = workout.notes.filter(note => note.by !== by);
    if (text) notes.push({ by, text });
    return { ...workout, notes };
  });
}
