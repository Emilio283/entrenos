import { TYPES } from "@/lib/data";
import type { Post } from "@/lib/domain/posts";
import type { Member, WorkoutType } from "@/lib/domain/types";
import { ranking } from "@/lib/domain/workouts";

export function standings(members: Member[], posts: Post[], me: string, expanded: boolean, type?: WorkoutType) {
  const totals = new Map(TYPES.map(key => [key, 0] as [WorkoutType, number]));
  for (const post of posts) {
    totals.set(post.type, (totals.get(post.type) ?? 0) + post.people.length);
  }
  const options = [...totals].sort((a, b) => b[1] - a[1]);
  const overall = ranking(members, posts);
  const sorted = type ? ranking(overall.map(row => row.person), posts, type) : overall;
  const rows = sorted.filter(({ person }, index) => expanded || index < 5 || person.id === me);
  return { rows, options, total: overall.reduce((sum, row) => sum + row.count, 0) };
}

export function album(posts: Post[], month: string, person: string) {
  return posts.filter(post => post.photos.length && post.date.startsWith(month)
    && (!person || post.people.includes(person)));
}
