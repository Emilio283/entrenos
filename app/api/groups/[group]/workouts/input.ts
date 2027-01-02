import { cleanPhoto } from "@/lib/clean-photo";
import { workoutPhoto } from "@/lib/photo-size";
import type { WorkoutType } from "@/lib/domain/types";

export function fail(error: string, status = 400): never {
  throw Response.json({ error }, { status });
}

type Input = {
  id?: string;
  owner?: string;
  expectedDate?: string;
  type?: WorkoutType;
  people?: string[];
  shares?: Record<string, boolean>;
  add?: string[];
  remove?: string[];
  removePhotos?: string[];
  confirmed?: string[];
  once?: boolean;
  note?: string;
  expectedNote?: string;
  bytes?: ArrayBuffer | null;
};

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function parseNote(value: unknown) {
  if (value === undefined) return;
  if (typeof value !== "string") fail("invalid");
  const text = value.trim().replace(/\r\n?|[\u2028\u2029]/g, "\n");
  let length = 0;
  let breaks = 0;
  for (const { segment } of segmenter.segment(text)) {
    if (segment === "\n") breaks++;
    if (++length > 250 || breaks > 3) fail("invalid_note");
  }
  return text;
}

export async function input(request: Request): Promise<Input> {
  const form = await request.formData().catch(() => fail("invalid"));
  const data = JSON.parse(String(form.get("data"))) as Input;
  if (!data || typeof data !== "object" || Array.isArray(data)) fail("invalid");
  const { id, type, people, once, add, remove, removePhotos, confirmed } = data;
  if (id !== undefined && (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id))) fail("invalid");
  if (type !== undefined && typeof type !== "string") fail("invalid");
  for (const ids of [people, add, remove, removePhotos, confirmed]) {
    if (ids !== undefined && (!Array.isArray(ids) || ids.some(id => typeof id !== "string"))) fail("invalid");
  }
  if (once !== undefined && typeof once !== "boolean") fail("invalid");
  const { shares } = data;
  if (shares !== undefined && (!shares || typeof shares !== "object" || Array.isArray(shares)
    || Object.values(shares).some(value => typeof value !== "boolean"))) fail("invalid");
  const fields = { owner: data.owner, expectedDate: data.expectedDate, id, type, shares, people, once, add, remove, removePhotos, confirmed,
    note: parseNote(data.note), expectedNote: parseNote(data.expectedNote) };
  const file = form.get("photo");
  if (file === null || file === "") return { ...fields, bytes: file === "" ? null : undefined };
  if (typeof file === "string" || file.type !== "image/jpeg") fail("invalid_photo");
  if (file.size > workoutPhoto.bytes) fail("too_large", 413);
  const bytes = await file.arrayBuffer();
  const view = new Uint8Array(bytes);
  if (view[0] !== 255 || view[1] !== 216) fail("invalid_photo");
  const clean = await cleanPhoto(bytes).catch(() => fail("invalid_photo"));
  if (!clean) fail("too_large", 413);
  return { ...fields, bytes: Uint8Array.from(clean).buffer };
}
