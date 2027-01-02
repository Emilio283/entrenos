import "./drafts";
import type { Post } from "@/lib/domain/posts";
import type { WorkoutType } from "@/lib/domain/types";

export type Draft = {
  id: string;
  type: WorkoutType;
  people: string[];
  confirmed?: string[];
  attempt?: { target?: string; date?: string; attached?: boolean; missingPhoto?: boolean };
  once: boolean;
  photo: Blob | null;
  note?: string;
};

export type Changes = Partial<Omit<Draft, "id" | "people" | "confirmed" | "attempt">> & {
  shares?: Record<string, boolean>;
  expectedNote?: string;
  add?: string[];
  remove?: string[];
  removePhotos?: string[];
};

export class RequestError extends Error {
  constructor(readonly code: string, readonly matches: string[] = [], readonly savedNote?: string) {
    super(code);
  }
}

export async function sendSave<T>(send: () => Promise<T>) {
  const offline = globalThis.navigator?.onLine === false;
  return send().catch(error => {
    if (!offline && error instanceof TypeError) throw new RequestError("network");
    throw error;
  });
}

export function lostAnswer(error: unknown) {
  return error instanceof RequestError && error.code === "network";
}

type Api = {
  saveWorkout: (groupId: string, draft: Draft & { owner: string }, author?: string) => Promise<Post>;
  editWorkout: (groupId: string, postId: string, changes: Changes, author?: string) => Promise<Post | null>;
  removeWorkout: (groupId: string, postId: string, author?: string) => Promise<void>;
  joinWorkout: (groupId: string, postId: string, photo: Blob | null, once: boolean, note?: string, author?: string, expectedDate?: string, requestId?: string) => Promise<Post>;
  leaveWorkout: (groupId: string, postId: string) => Promise<void>;
  rejoinWorkout: (groupId: string, postId: string) => Promise<Post>;
  openOnce: (photoId: string) => Promise<Blob & { photo: Blob; note: string | null }>;
};

export async function requestError(response: Response, requireCode = false) {
  const { status } = response;
  if (status === 413) return new RequestError("too_large");
  if (status < 400 || status >= 500 || status === 408 || status === 429) return new RequestError("failed");
  const data = await response.json().catch(() => null);
  const fallback = !requireCode && status === 401 ? "signed_out" : "refused";
  if (status === 409 && data?.error === "note_changed" && typeof data.savedNote === "string")
    return new RequestError("note_changed", [], data.savedNote);
  return new RequestError(data?.error ?? fallback, data?.matches);
}

async function request(url: string, method: string, body?: FormData, author?: string) {
  const response = await fetch(url, { method, body, ...(author && { headers: { "X-Author": author } }) }).catch(() => {
    throw new RequestError("network");
  });
  if (!response.ok) throw await requestError(response, !!body);
  return response;
}

function fields({ photo, ...data }: Changes & { id?: string; owner?: string; expectedDate?: string }) {
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  if (photo !== undefined) body.set("photo", photo ?? "");
  return body;
}

const workouts = (group: string, id?: string) =>
  `/api/groups/${encodeURIComponent(group)}/workouts` + (id ? "/" + encodeURIComponent(id) : "");

export const photoUrl = (id: string) => `/api/photos/${encodeURIComponent(id)}`;

export const {
  saveWorkout, editWorkout, removeWorkout, joinWorkout, leaveWorkout, rejoinWorkout, openOnce,
}: Api = {
  saveWorkout: async (group, draft, author) =>
    (await request(workouts(group), "POST", fields(draft), author)).json(),
  editWorkout: async (group, id, changes, author) =>
    (await request(workouts(group, id), "PATCH", fields(changes), author)).json(),
  removeWorkout: async (group, id, author) => {
    await request(workouts(group, id), "DELETE", undefined, author);
  },
  joinWorkout: async (group, id, photo, once, note, owner, expectedDate, requestId) =>
    (await request(workouts(group, id) + "?join", "POST", fields({ id: requestId, photo, once, note, owner, expectedDate }), owner)).json(),
  leaveWorkout: async (group, id) => {
    await request(workouts(group, id) + "?leave", "POST");
  },
  rejoinWorkout: async (group, id) =>
    (await request(workouts(group, id) + "?rejoin", "POST")).json(),
  openOnce: async id => {
    const response = await request(photoUrl(id) + "/open", "POST");
    const encoded = response.headers.get("X-Workout-Note");
    const note = encoded && new TextDecoder().decode(Uint8Array.from(
      atob(encoded.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0),
    ));
    const photo = await response.blob();
    return Object.assign(photo.slice(0, photo.size, photo.type), { photo, note });
  },
};
