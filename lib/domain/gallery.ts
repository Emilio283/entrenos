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

export function annualRanking(members: Member[], posts: Post[], year: string) {
  return ranking(members, album(posts, year));
}

export function leaders(rows: ReturnType<typeof ranking>, me: string) {
  const mine = rows.findIndex(row => row.person.id === me);
  return mine < 5 ? rows.slice(0, 5) : [...rows.slice(0, 4), rows[mine]];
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

export function tileDate(posts: Post[], locale: string, showMonth: boolean) {
  const year = posts[0]?.date.slice(0,4);
  const multiple = showMonth && posts.some(post => !post.date.startsWith(year));
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC", day: "numeric",
    month: showMonth ? "short" : undefined,
    year: multiple ? "numeric" : undefined,
  });
}

export function nextPage(pages: number, visible: number, trigger: "manual" | "automatic" | "focused") {
  if (trigger === "focused") return;
  return { pages: pages + 1, focus: trigger === "manual" ? visible : -1 };
}
