import type { Post } from "./posts";
import type { Member, WorkoutType } from "./types";
import { ranking } from "./workouts";

export function album(posts: Post[], month: string, person?: string, type?: WorkoutType, filterOf?: GroupTypes["filterOf"]) {
  return posts.filter(p => p.date.startsWith(month) && (!person || p.people.includes(person)) &&
    (!type || (filterOf ? filterOf(p.type) : p.type) === type));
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

export function pageSize(width: number, height: number, desktop: boolean, small: boolean) {
  const gap = desktop ? 8 : 4;
  // Four tiles of four different days have a line and space between each, 52px in all.
  const columns = small || (width - 52) / 4 < 75 ? 3 : desktop && width >= 720 ? 8 : width > 540 ? 6 : 4;
  const between = desktop ? 12 : 11;
  const overhead = 18 + gap + between;
  const rows = Math.max(1, Math.min(desktop ? 5 : 6, Math.floor((height + between) / (88 + overhead))));
  const widthLimit = (width - gap * (columns - 1)) / columns;
  const limit = small ? Math.min(300, height - overhead) : Math.floor((height + between) / rows) - overhead;
  const tile = Math.max(88, Math.min(limit, Math.round(widthLimit * (small ? 1.22 : 1.16))));
  return { columns, rows, tile, gap, between };
}

export function galleryPages(posts: Post[], month: string, anchor: string | null, size: {
  width: number; height: number; desktop: boolean;
}) {
  const months = new Map<string, Post[]>([[month, []]]);
  for (const post of posts) {
    const key = post.date.slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key)!.push(post);
  }
  const pages = [...months.keys()].sort().reverse().flatMap(key => {
    const items = months.get(key)!;
    const layout = pageSize(size.width, size.height, size.desktop, items.length <= 3);
    const count = layout.columns * layout.rows;
    return Array.from({ length: Math.max(1, Math.ceil(items.length / count)) }, (_, i) => ({
      month: key, items, start: i * count, end: Math.min((i + 1) * count, items.length), layout,
    }));
  });
  const offset = Math.max(0, months.get(month)!.findIndex(post => post.id === anchor));
  const index = pages.findIndex(page => page.month === month && (page.start === offset || (page.start < offset && offset < page.end)));
  return { older: pages[index + 1], current: pages[index], newer: pages[index - 1] };
}

export type GalleryPage = ReturnType<typeof galleryPages>["current"];

export function dayRows({ items, start, end, layout }: GalleryPage) {
  const rows = [];
  for (let i = start; i < end; i += layout.columns) {
    const groups: Post[][] = [];
    for (const post of items.slice(i, Math.min(end, i + layout.columns))) {
      const last = groups.at(-1);
      if (last?.[0].date === post.date) last.push(post);
      else groups.push([post]);
    }
    const resumed = items[i - 1]?.date === items[i].date;
    const continuous = i > start && groups.length === 1 && items[i - layout.columns].date === items[i].date;
    rows.push({ groups, resumed, continuous });
  }
  return rows;
}
