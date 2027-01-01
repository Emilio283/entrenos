"use client";

import { useText } from "@/components/language";
import { typeName, typePicture } from "@/lib/domain/group-types";
import type { WorkoutType } from "@/lib/domain/types";
import { useGroup } from "./context";

export function useTypes() {
  const { id: group, types } = useGroup();
  const { t } = useText();
  const own = types.filter((type) => type.own);
  return {
    options: own.filter((type) => type.shown || type.id === "otro"),
    filters: own,
    nameOf: (id: WorkoutType) => typeName(id, types, t.types),
    pictureOf: (id: WorkoutType) => typePicture(id, types, group),
    filterOf: (id: WorkoutType) => own.some((type) => type.id === id) ? id : "otro",
  };
}
