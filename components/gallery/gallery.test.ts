import { expect, it } from "vitest";
import { album, albumMonths, latestMonth, leaders, nextPage, page, standings, tileDate, workoutYears } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";

const members = ["a","b","c"].map(id => ({ id, name: id, photo: null, joined: true }));
const posts: Post[] = [
  { id: "3", people: ["a","b"], date: "2027-01-03", type: "gym" as const },
  { id: "2", people: ["a"], date: "2027-01-02", type: "cardio" as const },
  { id: "1", people: ["c"], date: "2026-01-01", type: "gym" as const },
].map(p => ({ ...p, createdAt: p.date, mine: false, photos: [], notes: [] }));

it("includes tagged people and separates months across years", () => {
  expect(album(posts,"2027-01","b")).toEqual([posts[0]]);
  expect(album(posts,"2027-01")).toEqual(posts.slice(0,2));
  expect(album(posts,"2027-02")).toEqual([]);
});

it("extends a single ordered prefix across partial pages", () => {
  const list = Array.from({length: 51}, (_,i) => ({...posts[0], id:String(i)}));
  expect(page(list,1)).toEqual(list.slice(0,24));
  expect(page(list,2)).toEqual(list.slice(0,48));
  expect(page(list,3)).toEqual(list);
});

it("ranks the year by type, counting shared participation and ties", () => {
  const { rows, totals } = standings(members, posts, "2027", groupTypes, "gym");
  expect(rows.map(r => [r.count,r.place])).toEqual([[1,1],[1,1],[0,3]]);
  expect(totals.slice(0,2)).toEqual([{type:"gym",count:2},{type:"cardio",count:1}]);
});

const groupTypes = {
  filters: ["gym", "cardio", "rowing", "otro"].map(id => ({ id })),
  filterOf: (id: string) => id === "visiting" ? "otro" : id,
};

it("ranks custom types and counts visiting types under other without relabeling posts", () => {
  const workouts = [{ ...posts[0], type: "rowing" }, { ...posts[1], type: "visiting" }];
  const { rows, totals } = standings(members, workouts, "2027", groupTypes, "otro");
  expect(totals.slice(0,2)).toEqual([{type:"rowing",count:2},{type:"otro",count:1}]);
  expect(rows.map(row => row.count)).toEqual([1,0,0]);
  expect(workouts[1].type).toBe("visiting");
});

it.each([4,5,8,12,30])("includes my row once within five for %i members", size => {
  const group = Array.from({length: size}, (_, i) => ({ ...members[0], id: String(i) }));
  const { rows } = standings(group, [], "2027", groupTypes);
  const me = group[size - 1].id;
  const visible = leaders(rows, me);
  expect(visible).toHaveLength(Math.min(5, size));
  expect(visible.slice(0, 4)).toEqual(rows.slice(0, 4));
  expect(visible.at(-1)?.person.id).toBe(me);
  expect(leaders(rows, "0")).toEqual(rows.slice(0,5));
});

it("keeps locked photos and default pictures in the all-months album", () => {
  const locked = { ...posts[0], photos: [{ id: "p", by: "a", once: true, opened: true, seenBy: [] }] };
  expect(album([locked, ...posts], "", "a")).toEqual([locked, ...posts.slice(0,2)]);
});

const photo = { id: "photo", by: "c", once: true, opened: false, seenBy: [] };

it("opens the last month with photos independently of the latest workout year", () => {
  const history = [posts[0], { ...posts[2], photos: [photo] }];
  expect(latestMonth(history, "2028-01-01")).toBe("2026-01");
  expect(workoutYears(history, "2028-01-01")).toEqual(["2027","2026"]);
  expect(latestMonth(history, "2028-01-01", "b")).toBe("2027-01");
});

it("defaults to the latest workout without photos and today for an empty history", () => {
  const today = "2028-01-01";
  expect(latestMonth(posts, today)).toBe("2027-01");
  expect(workoutYears(posts, today)).toEqual(["2027","2026"]);
  expect(latestMonth([], today)).toBe("2028-01");
  expect(workoutYears([], today)).toEqual(["2028"]);
});

it("uses the latest shared photo month for a participant's profile", () => {
  const history = [{ ...posts[0], photos: [{ ...photo, by: "a" }] }, { ...posts[2], photos: [photo] }];
  expect(latestMonth(history, "2028-01-01", "b")).toBe("2027-01");
  expect(latestMonth(history, "2028-01-01", "c")).toBe("2026-01");
});

it("keeps zero rows in the group but counts only the selected member in profile totals", () => {
  const { rows } = standings(members, posts, "2027", groupTypes);
  expect(rows.find(row => row.person.id === "c")?.count).toBe(0);
  const { totals } = standings([members[2]], posts, "2027", groupTypes);
  expect(totals.every(row => row.count === 0)).toBe(true);
});

it("adds years to all-month captions only when years differ", () => {
  const date = tileDate(posts, "en-US", true);
  expect(date.format(new Date(posts[0].date))).toBe("Jan 3, 2027");
  expect(date.format(new Date(posts[2].date))).toBe("Jan 1, 2026");
  expect(tileDate(posts.slice(0,2), "en-US", true).format(new Date(posts[0].date))).toBe("Jan 3");
  expect(tileDate(posts, "en-US", false).format(new Date(posts[0].date))).toBe("3");
});

it("replaces fifth place when I am sixth", () => {
  const group = Array.from({length: 6}, (_, i) => ({ ...members[0], id: String(i) }));
  const { rows } = standings(group, [], "2027", groupTypes);
  expect(leaders(rows, "5")).toEqual([...rows.slice(0, 4), rows[5]]);
  expect(leaders(rows, "0")).toHaveLength(5);
});

it("focuses the first new tile only after a manual request and pauses while More has focus", () => {
  expect(nextPage(1, 24, "manual")).toEqual({ pages: 2, focus: 24 });
  expect(nextPage(1, 24, "automatic")).toEqual({ pages: 2, focus: -1 });
  expect(nextPage(1, 24, "focused")).toBeUndefined();
});

it("includes a new month across time zones and extends back to the oldest workout", () => {
  const history = [{ ...posts[0], date: "2027-01-01" }, { ...posts[1], date: "2025-12-31" }];
  const months = albumMonths(history, "2026-12-31");
  expect(months).toHaveLength(14);
  expect(months.slice(0,2)).toEqual(["2027-01","2026-12"]);
  expect(months.at(-1)).toBe("2025-12");
  expect(albumMonths([], "2027-01-01")).toEqual(["2027-01"]);
  expect(albumMonths(history.slice(0,1), "2027-02-01")).toEqual(["2027-02","2027-01"]);
  expect(albumMonths(history.slice(0,1), "2026-12-31")).toEqual(["2027-01","2026-12"]);
});

it("starts the desktop album with two whole rows and extends it without skipping the last partial row", () => {
  const list = Array.from({ length: 31 }, (_, i) => ({ ...posts[0], id: String(i) }));
  expect(page(list, 1, 9)).toEqual(list.slice(0,18));
  expect(page(list, 2, 9)).toEqual(list.slice(0,27));
  expect(page(list, 3, 9)).toEqual(list);
  expect(page(list, 1, 10)).toEqual(list.slice(0,20));
});
