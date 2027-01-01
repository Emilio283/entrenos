import sharp from "sharp";
import { isType } from "@/lib/data";
import type { WorkoutType } from "@/lib/domain/types";

export function fail(error: string, status = 400): never {
  throw Response.json({ error }, { status });
}

type Input = {
  id?: string;
  type?: WorkoutType;
  people?: string[];
  once?: boolean;
  bytes?: ArrayBuffer | null;
};

export async function input(request: Request): Promise<Input> {
  const form = await request.formData().catch(() => fail("invalid"));
  const data = JSON.parse(String(form.get("data"))) as Input;
  if (!data || typeof data !== "object" || Array.isArray(data)) fail("invalid");
  const { id, type, people, once } = data;
  if (id !== undefined && (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id))) fail("invalid");
  if (type !== undefined && !isType(type)) fail("invalid");
  if (people !== undefined && (!Array.isArray(people) || people.some(p => typeof p !== "string"))) fail("invalid");
  if (once !== undefined && typeof once !== "boolean") fail("invalid");
  const file = form.get("photo");
  if (file === null || file === "") return { id, type, people, once, bytes: file === "" ? null : undefined };
  if (typeof file === "string" || file.type !== "image/jpeg") fail("invalid_photo");
  if (file.size > 4_000_000) fail("too_large", 413);
  const bytes = await file.arrayBuffer();
  const view = new Uint8Array(bytes);
  if (view[0] !== 255 || view[1] !== 216) fail("invalid_photo");
  await sharp(bytes, { limitInputPixels: 25_000_000, failOn: "warning" })
    .raw().toBuffer().catch(() => fail("invalid_photo"));
  return { id, type, people, once, bytes };
}
