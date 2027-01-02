import { TYPES } from "../data.ts";
import { workoutsIn } from "./visibility.ts";
import type { BuiltInType, Group, GroupType, State, WorkoutType } from "./types";

export type TypeInGroup = GroupType & { own: boolean };

export const standardTypes: GroupType[] = TYPES.map((id) => ({
  id,
  name: null,
  photo: null,
  shown: true,
}));

export const isBuiltIn = (id: WorkoutType): id is BuiltInType => TYPES.some((type) => type === id);

export const canLog = (group: Group, id: WorkoutType) =>
  id === "otro" || group.types.some((type) => type.id === id && type.shown);

export function typesIn(state: State, group: Group): TypeInGroup[] {
  const other = standardTypes.filter(
    ({ id }) => id === "otro" && !group.types.some((type) => type.id === id),
  );
  const listed = [...group.types, ...other];
  const own = new Set(listed.map((type) => type.id));
  const used = new Set(workoutsIn(state, group.id).map((workout) => workout.type));
  const visiting = new Map(
    state.groups
      .flatMap((item) => item.types)
      .filter((type) => used.has(type.id) && !own.has(type.id))
      .map((type) => [type.id, type]),
  );
  return [
    ...listed.map((type) => ({ ...type, own: true })),
    ...[...visiting.values()].map((type) => ({ ...type, own: false })),
  ];
}

export function typeName(
  id: WorkoutType,
  types: GroupType[],
  builtIn: Record<BuiltInType, string>,
) {
  return types.find((type) => type.id === id)?.name ?? builtIn[isBuiltIn(id) ? id : "otro"];
}

export function groupTypePhoto(group: string, photo: string) {
  return "/api/groups/" + encodeURIComponent(group) + "?photo=" + encodeURIComponent(photo);
}

export const groupPhotos: BuiltInType[] = ["gym", "cardio", "escalada", "natacion", "otro"];

export function groupPicture({ id, photo }: Pick<Group, "id" | "photo">) {
  return photo ? isBuiltIn(photo) ? `/tipos/${photo}.jpg` : groupTypePhoto(id, photo) : null;
}

export function typePicture(id: WorkoutType, types: GroupType[], group: string) {
  const photo = types.find((type) => type.id === id)?.photo;
  return photo ? groupTypePhoto(group, photo) : `/tipos/${isBuiltIn(id) ? id : "otro"}.jpg`;
}
