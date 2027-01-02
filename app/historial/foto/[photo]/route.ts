import { noStore, photoHeaders } from "@/lib/photo-headers";
import { privacyLocked } from "@/lib/domain/workouts";
import { currentAccount } from "@/lib/access";
import { readPhoto } from "@/lib/storage";
import { pastGroups } from "../../history";

export async function GET(request: Request, { params }: RouteContext<"/historial/foto/[photo]">) {
  const { photo } = await params;
  const account = await currentAccount();
  if (!account?.person || request.headers.get("sec-fetch-site") === "cross-site" || !/^[\w-]+$/.test(photo) ||
    !pastGroups(account.state, account.person.id).some(g => g.rows.some(w => w.photo === photo)))
    return new Response(null, { status: 404, headers: noStore });
  const locked = account.state.workouts.some(w => w.photos.some(p => p.id === photo && privacyLocked(p)));
  const stream = await readPhoto("photos/" + photo + ".jpg", locked);
  if (!stream) return new Response(null, { status: 404, headers: noStore });
  return new Response(stream, { headers: photoHeaders(locked) });
}
