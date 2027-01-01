import { currentAccount } from "@/lib/access";
import { readPhoto } from "@/lib/storage";
import { canRead, pathFor, prefix } from "../photos";

export async function GET(_: Request, { params }: { params: Promise<{ photo: string }> }) {
  const { photo } = await params;
  const account = await currentAccount();
  if (!account) return new Response(null, { status: 401 });
  if (!account.person || !/^[\w-]+$/.test(photo) ||
    !canRead(account.state, account.person.id, prefix + photo))
    return new Response(null, { status: 404 });
  const stream = await readPhoto(pathFor(photo));
  if (!stream) return new Response(null, { status: 404 });
  return new Response(stream, { headers: {
    "Content-Type": "image/jpeg",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
