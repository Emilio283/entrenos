import { noStore, photoHeaders } from "@/lib/photo-headers";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isPortrait } from "@/lib/data";
import { administers } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { identity, sessionFor } from "@/lib/session";
import { bootstrapAdmin } from "@/lib/access";
import { readPhoto } from "@/lib/storage";
import { canRead, pathFor, prefix } from "../photos";

function manages(state: State, email: string, person: string) {
  return state.groups.some(group => group.people.some(p => p.id === person)
    && administers(state, group, email, bootstrapAdmin(group.id, email)));
}

export async function GET(_: Request, { params }: { params: Promise<{ photo: string }> }) {
  const { photo } = await params;
  const user = await identity();
  if (!user) return new Response(null, { status: 404, headers: noStore });
  const original = isPortrait(photo);
  const url = prefix + photo;
  const { state, email, person } = user;
  const owner = state.people.find(p => p.photo === url && (!original || p.id === photo));
  const allowed = owner && (sessionFor(user)
    ? (person && canRead(state, person.id, url)) || manages(state, email, owner.id)
    : owner.email?.toLowerCase() === email);
  if (!allowed || !/^[\w-]+$/.test(photo))
    return new Response(null, { status: 404, headers: noStore });
  const stream = original
    ? new Uint8Array(await readFile(join(process.cwd(), "private", "faces", photo + ".jpg")))
    : await readPhoto(pathFor(photo), true);
  if (!stream) return new Response(null, { status: 404, headers: noStore });
  return new Response(stream, { headers: photoHeaders(true) });
}
