import type { Post } from "./posts";
import type { Member, WorkoutType } from "./types";
import { ranking } from "./workouts";

export function album(posts: Post[], month: string, person?: string) {
  return posts.filter(p => p.date.startsWith(month) && (!person || p.people.includes(person)));
}

export function latestMonth(posts: Post[], today: string, person?: string) {
  const history = person ? album(posts, "", person) : posts;
  const latest = history.find(post => post.photos.length) ?? history[0];
  return (latest?.date ?? today).slice(0,7);
}

export function albumMonths(posts: Post[], today: string) {
  const newest = posts[0]?.date ?? today;
  const oldest = posts.at(-1)?.date ?? today;
  const start = new Date((oldest < today ? oldest : today).slice(0,7) + "-01");
  const end = (newest > today ? newest : today).slice(0,7);
  const cursor = new Date(end + "-01");
  const months: string[] = [];
  while (cursor >= start) {
    months.push(cursor.toISOString().slice(0,7));
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
  }
  return months;
}

export function workoutYears(posts: Post[], today: string) {
  if (!posts.length) return [today.slice(0,4)];
  return [...new Set(posts.map(post => post.date.slice(0,4)))].sort().reverse();
}

export function page(posts: Post[], pages: number, columns?: number) {
  return posts.slice(0, columns ? columns * (pages + 1) : pages * 24);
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
