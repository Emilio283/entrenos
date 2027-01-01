import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isPortrait } from "@/lib/data";
import { sharedGroups } from "@/lib/domain/visibility";
import { identity } from "@/lib/session";
import { currentAccount } from "@/lib/access";
import { readPhoto } from "@/lib/storage";
import { canRead, pathFor, prefix } from "../photos";

export async function GET(_: Request, { params }: { params: Promise<{ photo: string }> }) {
  const { photo } = await params;
  const account = await currentAccount();
  const original = isPortrait(photo);
  const user = !original && !account && await identity();
  const allowed = original
    ? account?.person && account.state.people.some(p => p.id === photo && p.photo === prefix + photo)
      && sharedGroups(account.state, account.email, photo).length
    : account?.person ? canRead(account.state, account.person.id, prefix + photo)
    : user && user.state.people.some(p => p.email?.toLowerCase() === user.email && p.photo === prefix + photo);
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
