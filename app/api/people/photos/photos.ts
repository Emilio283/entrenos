import "server-only";
import { createHash } from "node:crypto";
import { signedCookie } from "@/lib/signed-cookie";
import { isPortrait, photoPrefix as prefix } from "@/lib/data";
import sharp from "sharp";
import type { State } from "@/lib/domain/types";
import { currentMembers, groupsOf } from "@/lib/domain/visibility";
import { readState, updateState } from "@/lib/state";
import { discardUnused } from "@/app/g/[group]/admin/changes";
import { deletePhoto, writePhoto } from "@/lib/storage";

export { prefix };
export const pathFor = (id: string) => "photos/" + id + ".jpg";
const limit = 1024 * 1024;

export function canRead(state: State, viewer: string, url: string) {
  const owner = state.people.find(p => p.photo === url);
  return !!owner && state.groups.some(group =>
    currentMembers(group).some(p => p.id === viewer) && group.people.some(p => p.id === owner.id));
}

export async function readBytes(source: Request | Response) {
  const reader = source.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks, size);
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

export const portraitUndo = signedCookie<string>("portrait_undo", 600);
export const portraitKey = (id: string, input: Buffer) =>
  createHash("sha256").update(id + ":").update(input).digest("hex");

export async function jpeg(input: Buffer, google = false, restore = false) {
  if (!input.length || input.length > limit) return null;
  try {
    const image = sharp(input, { limitInputPixels: google ? 16000000 : 512 * 512, failOn: "warning" });
    const { format, width, height } = await image.metadata();
    if (!google && (format !== "jpeg" || width !== height || (!restore && width !== 512))) return null;
    if (restore) {
      await image.raw().toBuffer();
      return new Uint8Array(input).buffer;
    }
    if (google && !["jpeg","png","webp"].includes(format)) return null;
    const clean = await image.autoOrient().resize(512,512).jpeg({ quality: 92 }).toBuffer();
    return new Uint8Array(clean).buffer;
  } catch {
    return null;
  }
}

export class Forbidden extends Error {}

export async function changePhoto(email: string, id: string, bytes: ArrayBuffer | null, group: string | null, confirmed = false, onlyEmpty = false) {
  const key = crypto.randomUUID();
  const photo = bytes ? prefix + key : null;
  let previous: string | null = null;
  try {
    if (bytes) await writePhoto(pathFor(key), bytes);
    await updateState(state => {
      const owner = state.people.find(p => p.id === id);
      if (photo && owner?.photo === photo) return state;
      if (onlyEmpty && owner?.photo) throw new Forbidden();
      const groups = groupsOf(state,email);
      if (!owner || owner.email?.toLowerCase() !== email || (!confirmed && !groups.length) ||
        (group === null ? (!confirmed && owner.joined) || owner.photo : !groups.some(g => g.id === group))) throw new Forbidden();
      previous = owner.photo;
      return { ...state, people: state.people.map(p => p === owner ? { ...p, photo } : p) };
    });
  } catch (error) {
    if (photo) await discardUnused(key);
    throw error;
  }
  await discard(previous);
  return photo;
}

export async function discard(url: string | null) {
  if (!url?.startsWith(prefix) || isPortrait(url.slice(prefix.length))) return;
  const path = pathFor(url.slice(prefix.length));
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await deletePhoto(path);
      return;
    } catch (error) {
      if (attempt === 2) console.error("Profile photo cleanup failed", error);
      else await new Promise(resolve => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }
}

export async function copyGooglePhoto(email: string, picture: string, confirmedId?: string) {
  try {
    const url = new URL(picture);
    if (url.origin !== "https://lh3.googleusercontent.com" || url.username || url.password) return;
    const state = await readState();
    const owner = state.people.find(p => p.email?.toLowerCase() === email);
    const confirmed = confirmedId !== undefined && owner?.id === confirmedId;
    if (!owner || (!confirmed && owner.joined) || owner.photo || (!confirmed && !groupsOf(state,email).length)) return;
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(3000) });
    if (!response.ok) return;
    const input = await readBytes(response);
    const bytes = input && await jpeg(input,true);
    if (bytes) await changePhoto(email,owner.id,bytes,null,confirmed);
  } catch {
    return;
  }
}
