import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isPortrait } from "@/lib/data";
import { administers } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { identity } from "@/lib/session";
import { bootstrapAdmin, currentAccount } from "@/lib/access";
import { readPhoto } from "@/lib/storage";
import { canRead, pathFor, prefix } from "../photos";

function manages(state: State, email: string, person: string) {
  return state.groups.some(group => group.people.some(p => p.id === person)
    && administers(state, group, email, bootstrapAdmin(group.id, email)));
}

export async function GET(_: Request, { params }: { params: Promise<{ photo: string }> }) {
  const { photo } = await params;
  const account = await currentAccount();
  const original = isPortrait(photo);
  const user = account ? null : await identity();
  const url = prefix + photo;
  const state = (account ?? user)?.state;
  const owner = state?.people.find(p => p.photo === url && (!original || p.id === photo));
  const allowed = owner && (user ? owner.email?.toLowerCase() === user.email
    : account && (account.person && canRead(account.state, account.person.id, url)
      || manages(account.state, account.email, owner.id)));
  if (!allowed || !/^[\w-]+$/.test(photo))
    return new Response(null, { status: 404 });
  const stream = original
    ? new Uint8Array(await readFile(join(process.cwd(), "private", "faces", photo + ".jpg")))
    : await readPhoto(pathFor(photo));
  if (!stream) return new Response(null, { status: 404 });
  return new Response(stream, { headers: {
    "Content-Type": "image/jpeg",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
