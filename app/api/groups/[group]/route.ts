import { renameGroup } from "@/lib/domain/groups";
import { manage, type Context } from "./people/write";

export function PATCH(request: Request, context: Context) {
  return manage(request, context, renameGroup);
}
