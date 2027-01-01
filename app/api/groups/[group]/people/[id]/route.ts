import { changeMember, updateRole } from "@/lib/domain/groups";
import { manage, type PersonContext } from "../write";

export async function PATCH(request: Request, context: PersonContext) {
  const { id } = await context.params;
  const newId = crypto.randomUUID();
  return manage(request, context, (state, group, fields, email) =>
    changeMember(state, group, email, fields, newId, id));
}

export async function DELETE(request: Request, context: PersonContext) {
  const { id } = await context.params;
  return manage(request.body ? request : null, context, (state, group, fields, email) =>
    updateRole(state, group.id, email, id, "remove",
      typeof fields.replacement === "string" ? fields.replacement : undefined, !group.admins.length));
}
