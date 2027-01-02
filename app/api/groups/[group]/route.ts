import { saveKey } from "@/app/g/[group]/admin/changes";
import { noStore, photoHeaders } from "@/lib/photo-headers";
import { bootstrapAdmin, currentAccount } from "@/lib/access";
import { typesIn } from "@/lib/domain/group-types";
import { administers, renameGroup } from "@/lib/domain/groups";
import { groupsOf } from "@/lib/domain/visibility";
import { readPhoto } from "@/lib/storage";
import { manage, type Context } from "./people/write";

export function PATCH(request: Request, context: Context) {
  return manage(request, context, (state, group, fields, email) =>
    renameGroup(state, group, fields, email, saveKey([email, fields.originalName, fields.name])));
}

export async function GET(request: Request, context: Context) {
  const account = await currentAccount();
  if (!account) return new Response(null, { status: 401, headers: noStore });
  const { state, email } = account;
  const { group } = await context.params;
  const photo = new URL(request.url).searchParams.get("photo");
  const target = state.groups.find(item => item.id === group);
  const bootstrap = bootstrapAdmin(group, email);
  if (!photo || !target || (!groupsOf(state, email).includes(target) && !administers(state, target, email, bootstrap)) ||
      (target.photo !== photo && !typesIn(state, target).some(type => type.photo === photo))) {
    return new Response(null, { status: 403, headers: noStore });
  }
  const bytes = await readPhoto("photos/" + photo + ".jpg");
  if (!bytes) return new Response(null, { status: 404, headers: noStore });
  return new Response(bytes, { headers: photoHeaders(true) });
}
