import { expect, test } from "vitest";
import type { State } from "@/lib/domain/types";
import { historyDate, pastGroups } from "./history";

test("past thumbnails reveal only the former author's own ordinary photos", () => {
  const me = "a";
  const group = { id: "g", name: "Group", admins: [], types: [], people: [{ id: me, name: "A", left: true as const }] };
  const workout = {
    id: "w", people: [me,"b"], createdBy: me, type: "gym", date: "2027-01-01", createdAt: "", notes: [],
    shares: [{ group: "g", by: me }],
    photos: [ { id: "theirs", by: "b", once: false, seenBy: [] }, { id: "mine", by: me, once: false, seenBy: [] } ],
  };
  const state: State = { people: [], groups: [group], workouts: [workout, { ...workout, id: "other", createdBy: "b" }] };
  expect(pastGroups(state, me)[0].rows).toEqual(["w", "other"].map(id => ({ id, type: "gym", date: workout.date, photo: "mine" })));
  workout.photos[1].once = true;
  expect(pastGroups(state, me)[0].rows[0].photo).toBeUndefined();
  expect(pastGroups(state, "b")).toEqual([]);
  delete state.groups[0].people[0].left;
  expect(pastGroups(state, me)).toEqual([]);
});

test.each(["es-UY", "en-US"])("history distinguishes the same day in different years in %s", locale => {
  expect(historyDate("2026-01-05", locale)).toContain("2026");
  expect(historyDate("2027-01-05", locale)).toContain("2027");
});
