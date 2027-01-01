import { changeMember } from "@/lib/domain/groups";
import { manage, type Context } from "./write";

export function POST(request: Request, context: Context) {
  const newId = crypto.randomUUID();
  return manage(request, context, (state, group, fields, email) => changeMember(state, group, email, fields, newId));
}
