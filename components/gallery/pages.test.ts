import { expect, it } from "vitest";
import { album, dayRows, galleryPages, type GalleryPage } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";

const phone = { width: 358, height: 630, desktop: false };
const compact = { width: 284, height: 420, desktop: false };
const narrow = { width: 328, height: 420, desktop: false };
const desktop = { width: 820, height: 638, desktop: true };

function workouts(count: number, month = "2027-01"): Post[] {
  return Array.from({ length: count }, (_, i) => ({
    id: month + "-" + i, date: month + "-" + String(28 - Math.floor(i / 10)).padStart(2, "0"), type: i % 2 ? "gym" : "rowing",
    createdAt: "", people: i % 3 ? ["a"] : ["b", "a"], notes: [], photos: [], mine: false,
  }));
}

function visible(page: GalleryPage) {
  return dayRows(page).flatMap(row => row.groups.flat());
}

it.each([0, 1, 20, 30, 60, 192])("fits %i workouts into complete rows without skipping or repeating any", count => {
  const posts = workouts(count);
  for (const size of [phone, compact, narrow, desktop]) {
    const seen: Post[] = [];
    let book = galleryPages(posts, "2027-01", null, size);
    expect(book.newer).toBeUndefined();
    for (let i = 0; i <= count; i++) {
      const { current, older } = book;
      const { rows, columns, gap, between, tile } = current.layout;
      const lines = dayRows(current);
      expect(tile).toBeGreaterThanOrEqual(88);
      expect(lines.length * (18 + gap + tile + between) - between).toBeLessThanOrEqual(size.height);
      expect(lines.length).toBeLessThanOrEqual(rows);
      seen.push(...visible(current));
      if (!older) break;
      expect(visible(current)).toHaveLength(columns * rows);
      book = galleryPages(posts, older.month, older.items[older.start].id, size);
      expect(book.newer?.start).toBe(current.start);
    }
    expect(seen).toEqual(posts);
  }
});

it("marks a resumed day on the next page and separates two dates on the same row", () => {
  const posts = workouts(36).map((post,i) => ({ ...post, date: i < 35 ? "2027-01-10" : "2027-01-09" }));
  const { current, older } = galleryPages(posts, "2027-01", null, phone);
  expect(dayRows(current).map(row => row.continuous)).toEqual([false,true,true,true,true]);
  const rows = dayRows(older!);
  expect(rows[0]).toMatchObject({ resumed: true, continuous: false });
  expect(rows.at(-1)?.groups.map(group => group.length)).toEqual([3, 1]);
  expect(rows.at(-1)?.continuous).toBe(false);
});

it("skips empty months in both directions and lands on the last newer page", () => {
  const posts = [...workouts(30), ...workouts(1, "2026-10")];
  const { older } = galleryPages(posts, "2027-01", posts[29].id, phone);
  expect(older?.month).toBe("2026-10");
  const october = galleryPages(posts, "2026-10", null, phone);
  expect(october.older).toBeUndefined();
  expect(october.newer?.month).toBe("2027-01");
  expect(october.newer?.start).toBe(20);
  const empty = galleryPages(posts, "2026-11", null, phone);
  expect(visible(empty.current)).toEqual([]);
  expect(empty.newer?.start).toBe(20);
  expect(empty.older?.month).toBe("2026-10");
});

it("filters tagged people and group types before splitting months and pages", () => {
  const posts = [...workouts(60), ...workouts(1, "2026-12"), ...workouts(12, "2026-11")];
  const gym = album(posts, "", "b", "gym", id => id);
  const { current, older } = galleryPages(gym, "2027-01", null, phone);
  expect(visible(current)).toHaveLength(10);
  expect(older?.month).toBe("2026-11");
  expect(visible(older!)).toHaveLength(2);
  expect(album(posts, "", "b", "otro", id => id === "rowing" ? "otro" : id)).toContain(posts[0]);
});

it("restores a workout on narrower screens and falls back if it was deleted", () => {
  const posts = workouts(60);
  for (const size of [phone, desktop, narrow, compact]) {
    const { current } = galleryPages(posts, "2027-01", posts[40].id, size);
    expect(visible(current)).toContain(posts[40]);
  }
  expect(galleryPages(posts, "2027-01", "missing", narrow).current.start).toBe(0);
});

it.each([[284, 3], [324, 3], [339, 3], [351, 3], [352, 4], [354, 4]])("keeps tiles of different days at 75px or more at %ipx and keeps the month anchor", (width, columns) => {
  const size = { ...compact, width };
  const posts = [...workouts(37), ...workouts(6, "2026-11")];
  const { current, older } = galleryPages(posts, "2027-01", posts[36].id, size);
  expect(current.layout.columns).toBe(columns);
  expect(visible(current)).toContain(posts[36]);
  expect(older?.month).toBe("2026-11");
  expect(galleryPages(posts, "2026-11", null, size).newer?.start).toBe(current.start);
});
