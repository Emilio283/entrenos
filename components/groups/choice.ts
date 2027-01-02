import type { Group, Person, State } from "@/lib/domain/types";
import { groupPicture } from "@/lib/domain/group-types";
import { membersOf, workoutsIn } from "@/lib/domain/visibility";
import { countFor } from "@/lib/domain/workouts";
import type { Choice, Unlinked } from "./home";

const first = (name = "") => name.trim().split(/\s+/)[0];

export function groupChoice(state: State, group: Group, viewer: string, year: string, only: boolean): Choice {
  const workouts = workoutsIn(state, group.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const members = membersOf(state, group.id);
  const names = new Map(members.map(member => [member.id, first(member.name)]));
  return {
    id: group.id, name: group.name, photo: groupPicture(group), started: workouts.length > 0, alone: members.length === 1,
    pending: group.admins.includes(viewer) ? group.invitations?.length ?? 0 : 0,
    count: countFor(workouts.filter(item => item.date.startsWith(year)), viewer),
    photos: workouts.flatMap(item => item.photos).filter(photo => !photo.once).slice(0, only ? 6 : 2)
      .map(photo => ({ id: photo.id, by: names.get(photo.by) ?? "" })),
    activity: workouts.filter(item => item.createdBy !== viewer).map(item => Date.parse(item.createdAt)),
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
