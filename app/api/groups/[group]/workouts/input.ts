import sharp from "sharp";
import type { WorkoutType } from "@/lib/domain/types";

export function fail(error: string, status = 400): never {
  throw Response.json({ error }, { status });
}

type Input = {
  id?: string;
  type?: WorkoutType;
  people?: string[];
  once?: boolean;
  note?: string;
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
  const { id, type, people, once } = data;
  if (id !== undefined && (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id))) fail("invalid");
  if (type !== undefined && typeof type !== "string") fail("invalid");
  if (people !== undefined && (!Array.isArray(people) || people.some(p => typeof p !== "string"))) fail("invalid");
  if (once !== undefined && typeof once !== "boolean") fail("invalid");
  const note = parseNote(data.note);
  const file = form.get("photo");
  if (file === null || file === "") return { id, type, people, once, note, bytes: file === "" ? null : undefined };
  if (typeof file === "string" || file.type !== "image/jpeg") fail("invalid_photo");
  if (file.size > 4_000_000) fail("too_large", 413);
  const bytes = await file.arrayBuffer();
  const view = new Uint8Array(bytes);
  if (view[0] !== 255 || view[1] !== 216) fail("invalid_photo");
  await sharp(bytes, { limitInputPixels: 25_000_000, failOn: "warning" })
    .raw().toBuffer().catch(() => fail("invalid_photo"));
  return { id, type, people, once, note, bytes };
}
