import { TYPES } from "../data.ts";
import type { GroupType } from "./types";

export const standardTypes: GroupType[] = TYPES.map(({ id }) => ({
  id,
  name: null,
  photo: null,
  shown: true,
}));
