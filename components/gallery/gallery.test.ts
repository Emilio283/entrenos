import { expect, it } from "vitest";
import { album, page, standings, leaders } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";

const members = ["a","b","c"].map(id => ({ id, name: id, photo: null, joined: true }));
const posts: Post[] = [
  { id: "3", people: ["a","b"], date: "2027-01-03", type: "gym" as const },
  { id: "2", people: ["a"], date: "2027-01-02", type: "cardio" as const },
  { id: "1", people: ["c"], date: "2026-01-01", type: "gym" as const },
].map(p => ({ ...p, createdAt: p.date, mine: false, photos: [] }));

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

it.each([4,5,8,12])("shows the top five and my row once for %i members", size => {
  const group = Array.from({length: size}, (_, i) => ({ ...members[0], id: String(i) }));
  const { rows } = standings(group, [], "2027", groupTypes);
  const me = group[size - 1].id;
  const visible = leaders(rows, me);
  expect(visible).toHaveLength(Math.min(6, size));
  expect(visible.at(-1)?.person.id).toBe(me);
  expect(leaders(rows, "0")).toEqual(rows.slice(0,5));
});

it("keeps locked photos and default pictures in the all-months album", () => {
  const locked = { ...posts[0], photos: [{ id: "p", by: "a", once: true, opened: true, seenBy: [] }] };
  expect(album([locked, ...posts], "", "a")).toEqual([locked, ...posts.slice(0,2)]);
});
