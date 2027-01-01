import type { State, WorkoutType } from "./types";
import { workoutsIn } from "./visibility";

export type PostPhoto = {
  id: string;
  by: string;
  once: boolean;
  opened: boolean;
  seenBy: string[];
};

export type Post = {
  id: string;
  people: string[];
  type: WorkoutType;
  date: string;
  createdAt: string;
  mine: boolean;
  photos: PostPhoto[];
};

export function postsIn(state: State, groupId: string, viewerId: string): Post[] {
  return workoutsIn(state, groupId)
    .map(({ id, people, type, date, createdAt, createdBy, photos }) => ({
      id,
      people,
      type,
      date,
      createdAt,
      mine: createdBy === viewerId,
      photos: photos.map((photo) => ({
        id: photo.id,
        by: photo.by,
        once: photo.once,
        opened: photo.seenBy.includes(viewerId),
        seenBy: photo.by === viewerId ? photo.seenBy : [],
      })),
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}
