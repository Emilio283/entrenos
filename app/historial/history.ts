import type { State } from "@/lib/domain/types";
import { currentMembers } from "@/lib/domain/visibility";

export function formerGroups(state: State, viewer: string) {
  return state.groups.filter(g => g.people.some(m => m.id === viewer) &&
    !currentMembers(g).some(m => m.id === viewer));
}

export function pastGroups(state: State, viewer: string) {
  return formerGroups(state, viewer).map(group => ({
    id: group.id, name: group.name, types: group.types.map(type => ({ ...type, photo: null })),
    rows: state.workouts.filter(w => w.createdBy === viewer && w.people.includes(viewer) &&
      w.shares.some(s => s.group === group.id)).map(({ id, type, date, photos }) => ({
        id, type, date, photo: photos.find(p => p.by === viewer && !p.once)?.id,
      })).sort((a,b) => b.date.localeCompare(a.date)),
  }));
}
