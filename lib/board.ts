import "server-only";
import { checkMembership, type requireMember } from "./access";
import type { Workout } from "./domain/types";
import { membersOf, workoutsIn } from "./domain/visibility";
import { HOME_GROUP, updateState } from "./state";

type Access = Awaited<ReturnType<typeof requireMember>>;

export function boardRows({ state }: Access) {
  return workoutsIn(state, HOME_GROUP).map(({ id, people, type, date, createdAt }) =>
    ({ id, people, type, date, createdAt }));
}

export async function updateBoard(
  access: Access,
  id: string,
  change: (all: Workout[], exists: boolean) => Workout[],
) {
  const email = access.state.people.find((person) => person.id === access.me.id)!.email!;
  const state = await updateState((current) => {
    checkMembership(current, HOME_GROUP, email.toLowerCase(), access.me.id);
    const exists = workoutsIn(current, HOME_GROUP).some((workout) => workout.id === id);
    if (!exists && current.workouts.some((workout) => workout.id === id)) return current;
    const workouts = change(current.workouts, exists);
    if (workouts === current.workouts) return current;
    const next = workouts.find((workout) => workout.id === id);
    const members = membersOf(current, HOME_GROUP);
    if (!exists && next && !members.some((person) => person.id === next.createdBy)) return current;
    return { ...current, workouts };
  });
  return boardRows({ ...access, state }).find((workout) => workout.id === id);
}
