import { bootstrapAdmin } from "@/app/g/[group]/admin/changes";
import { currentAccount } from "@/lib/access";
import { typesIn } from "@/lib/domain/group-types";
import { administers, renameGroup } from "@/lib/domain/groups";
import { groupsOf } from "@/lib/domain/visibility";
import { readPhoto } from "@/lib/storage";
import { manage, type Context } from "./people/write";

export function PATCH(request: Request, context: Context) {
  return manage(request, context, renameGroup);
}

export async function GET(request: Request, context: Context) {
  const account = await currentAccount();
  if (!account) return new Response(null, { status: 401 });
  const { state, email } = account;
  const { group } = await context.params;
  const photo = new URL(request.url).searchParams.get("photo");
  const target = state.groups.find(item => item.id === group);
  const bootstrap = bootstrapAdmin(group, email);
  if (!photo || !target || (!groupsOf(state, email).includes(target) && !administers(state, target, email, bootstrap)) ||
      !typesIn(state, target).some(type => type.photo === photo)) {
    return new Response(null, { status: 403 });
  }
  const bytes = await readPhoto("photos/" + photo + ".jpg");
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(bytes, { headers: {
    "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
