import "server-only";
import type { State, Workout } from "./domain/types";
import { membersOf, workoutsIn } from "./domain/visibility";
import { HOME_GROUP, readState, updateState } from "./state";

function rows(state: State) {
  return workoutsIn(state, HOME_GROUP).map(({ id, people, type, date, createdAt }) =>
    ({ id, people, type, date, createdAt }));
}

export async function readBoard() {
  const state = await readState();
  const people = membersOf(state, HOME_GROUP);
  return { people, workouts: rows(state) };
}

export async function updateBoard(id: string, change: (all: Workout[], exists: boolean) => Workout[]) {
  const state = await updateState((current) => {
    const exists = workoutsIn(current, HOME_GROUP).some((workout) => workout.id === id);
    if (!exists && current.workouts.some((workout) => workout.id === id)) return current;
    const workouts = change(current.workouts, exists);
    if (workouts === current.workouts) return current;
    const next = workouts.find((workout) => workout.id === id);
    if (!exists && next && !membersOf(current, HOME_GROUP).some((person) => person.id === next.createdBy)) {
      return current;
    }
    return { ...current, workouts };
  });
  return rows(state).find((workout) => workout.id === id);
}
