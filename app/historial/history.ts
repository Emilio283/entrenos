import type { State } from "@/lib/domain/types";
import { currentMembers, workoutsIn } from "@/lib/domain/visibility";

export function historyDate(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale, { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" });
}

export function formerGroups(state: State, viewer: string) {
  return state.groups.filter(g => !g.deleted && g.people.some(m => m.id === viewer) &&
    !currentMembers(g).some(m => m.id === viewer));
}

export function pastGroups(state: State, viewer: string) {
  return formerGroups(state, viewer).map(group => ({
    id: group.id, name: group.name, types: group.types.map(type => ({ ...type, photo: null })),
    rows: workoutsIn(state, group.id).filter(w => w.people.includes(viewer)).map(({ id, type, date, photos }) => ({
        id, type, date, photo: photos.find(p => p.by === viewer && !p.once)?.id,
      })).sort((a,b) => b.date.localeCompare(a.date)),
  }));
}
