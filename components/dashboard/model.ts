import type { Post } from "@/lib/domain/posts";
import type { Member, WorkoutType } from "@/lib/domain/types";
import { ranking } from "@/lib/domain/workouts";

type GroupFilters = {
  filters: { id: WorkoutType }[];
  filterOf: (id: WorkoutType) => WorkoutType;
};

export function standings(
  { filters, filterOf }: GroupFilters,
  members: Member[],
  posts: Post[],
  me: string,
  expanded: boolean,
  type?: WorkoutType,
) {
  const totals = new Map(filters.map(({ id }) => [id, 0]));
  const counted = posts.map(post => {
    const key = filterOf(post.type);
    totals.set(key, (totals.get(key) ?? 0) + post.people.length);
    return { type: key, people: post.people };
  });
  const options = [...totals].sort((a, b) => b[1] - a[1]);
  const overall = ranking(members, posts);
  const sorted = type ? ranking(overall.map(row => row.person), counted, type) : overall;
  const rows = sorted.filter(({ person }, index) => expanded || index < 5 || person.id === me);
  return { rows, options, total: overall.reduce((sum, row) => sum + row.count, 0) };
}

export function album(posts: Post[], month: string, person: string) {
  return posts.filter(post => post.date.startsWith(month)
    && (!person || post.people.includes(person)));
}
