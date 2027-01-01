import type { Post } from "./posts";
import type { Member, WorkoutType } from "./types";
import { ranking } from "./workouts";

export function album(posts: Post[], month: string, person?: string) {
  return posts.filter(p => p.date.startsWith(month) && (!person || p.people.includes(person)));
}

export function page(posts: Post[], pages: number) {
  return posts.slice(0, pages * 24);
}

type GroupTypes = {
  filters: { id: WorkoutType }[];
  filterOf: (id: WorkoutType) => WorkoutType;
};

export function standings(
  members: Member[], posts: Post[], year: string, { filters, filterOf }: GroupTypes, type?: WorkoutType,
) {
  const annual = posts.filter(p => p.date.startsWith(year))
    .map(p => ({ people: p.people, type: filterOf(p.type) }));
  const all = ranking(members, annual);
  const ordered = all.map(row => row.person);
  const totals = filters.map(({ id: type }) => ({
    type,
    count: ranking(members, annual, type).reduce((sum, row) => sum + row.count, 0),
  })).sort((a,b) => b.count - a.count);
  return { rows: type ? ranking(ordered, annual, type) : all, totals };
}
