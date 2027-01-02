import { addPeople, changeMember } from "@/lib/domain/groups";
import { manage, type Context } from "./write";

export function POST(request: Request, context: Context) {
  const newId = crypto.randomUUID();
  return manage(request, context, (state, group, fields, email) =>
    fields.emails !== undefined ? addPeople(state, group, email, fields.emails, newId) : changeMember(state, group, email, fields, newId));
}
