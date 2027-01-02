import type { Group, Person, State } from "@/lib/domain/types";
import { membersOf, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";
import type { Choice, Unlinked } from "./home";

const first = (name = "") => name.trim().split(/\s+/)[0];

export function groupChoice(state: State, group: Group, viewer: string, year: string, only: boolean): Choice {
  const workouts = workoutsIn(state, group.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const names = new Map(membersOf(state, group.id).map(member => [member.id, first(member.name)]));
  const activity = workouts.filter(item => item.createdBy !== viewer);
  return {
    id: group.id, name: group.name, admin: group.admins.includes(viewer),
    count: countFor(workouts.filter(item => item.date.startsWith(year)), viewer),
    photos: workouts.flatMap(item => item.photos).filter(photo => !photo.once).slice(0, only ? 6 : 2)
      .map(photo => ({ id: photo.id, by: names.get(photo.by) ?? "" })),
    activity: activity.map(item => Date.parse(item.createdAt)),
    ...(only && {
      authors: activity.map(item => names.get(item.createdBy) ?? ""),
      others: [...names].flatMap(([id, name]) => id === viewer ? [] : name),
    }),
  };
}

export function unlinkedGroup(state: State, group: Group, owner: Person | undefined, year: string): Unlinked {
  const workouts = workoutsIn(state, group.id);
  const members = membersOf(state, group.id);
  const free = new Set(state.people.filter(person => !person.email).map(person => person.id));
  return {
    id: group.id, name: group.name, count: workouts.filter(item => item.date.startsWith(year)).length,
    people: owner?.name || owner?.joined ? [] : members.filter(member => free.has(member.id))
      .map(member => ({ id: member.id, name: member.name, photo: member.photo, count: countFor(workouts, member.id) })),
    names: members.map(member => member.name),
  };
}
