import { TYPES } from "../data";
import type { Post } from "./posts";
import type { Member, WorkoutType } from "./types";
import { ranking } from "./workouts";

export function album(posts: Post[], month: string, person?: string) {
  return posts.filter(p => p.date.startsWith(month) && (!person || p.people.includes(person)));
}

export function page(posts: Post[], pages: number) {
  return posts.slice(0, pages * 24);
}

export function standings(members: Member[], posts: Post[], year: string, type?: WorkoutType) {
  const annual = posts.filter(p => p.date.startsWith(year));
  const all = ranking(members, annual);
  const ordered = all.map(row => row.person);
  const totals = TYPES.map(type => ({
    type,
    count: ranking(members, annual, type).reduce((sum, row) => sum + row.count, 0),
  })).sort((a,b) => b.count - a.count);
  return { rows: type ? ranking(ordered, annual, type) : all, totals };
}
