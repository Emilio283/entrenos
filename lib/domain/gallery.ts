import type { Post } from "./posts";
import type { Member, WorkoutType } from "./types";
import { ranking } from "./workouts";

export function album(posts: Post[], month: string, person?: string) {
  return posts.filter(p => p.date.startsWith(month) && (!person || p.people.includes(person)));
}

export function page(posts: Post[], pages: number) {
  return posts.slice(0, pages * 24);
}

export function annualRanking(members: Member[], posts: Post[], year: string) {
  return ranking(members, album(posts, year));
}

export function leaders(rows: ReturnType<typeof ranking>, me: string) {
  return rows.filter(({ person }, index) => index < 5 || person.id === me);
}

type GroupTypes = {
  filters: { id: WorkoutType }[];
  filterOf: (id: WorkoutType) => WorkoutType;
};

export function standings(
  members: Member[], posts: Post[], year: string, { filters, filterOf }: GroupTypes, type?: WorkoutType,
) {
  const ids = new Set(members.map(member => member.id));
  const counts = new Map(filters.map(({ id }) => [id, 0]));
  const annual = album(posts, year).map(post => {
    const key = filterOf(post.type);
    const people = post.people.filter(id => ids.has(id));
    counts.set(key, (counts.get(key) ?? 0) + people.length);
    return { people, type: key };
  });
  const totals = Array.from(counts, ([type, count]) => ({ type, count })).sort((a,b) => b.count - a.count);
  const all = ranking(members, annual);
  return { rows: type ? ranking(all.map(row => row.person), annual, type) : all, totals };
}
