import type { Post } from "@/lib/domain/posts";
import type { WorkoutType } from "@/lib/domain/types";

export type Draft = {
  id: string;
  type: WorkoutType;
  people: string[];
  once: boolean;
  photo: Blob | null;
};

export type Changes = Partial<Omit<Draft, "id">>;

export class RequestError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

type Api = {
  saveWorkout: (groupId: string, draft: Draft) => Promise<Post>;
  editWorkout: (groupId: string, postId: string, changes: Changes) => Promise<Post>;
  removeWorkout: (groupId: string, postId: string) => Promise<void>;
  joinWorkout: (groupId: string, postId: string, photo: Blob | null, once: boolean) => Promise<Post>;
  leaveWorkout: (groupId: string, postId: string) => Promise<void>;
  rejoinWorkout: (groupId: string, postId: string) => Promise<Post>;
  openOnce: (photoId: string) => Promise<Blob>;
};

const pending = async () => {
  throw new RequestError("pending");
};

export const {
  saveWorkout,
  editWorkout,
  removeWorkout,
  joinWorkout,
  leaveWorkout,
  rejoinWorkout,
  openOnce,
}: Api = {
  saveWorkout: pending,
  editWorkout: pending,
  removeWorkout: pending,
  joinWorkout: pending,
  leaveWorkout: pending,
  rejoinWorkout: pending,
  openOnce: pending,
};

export const photoUrl = (photoId: string) => `/api/photos/${photoId}`;
