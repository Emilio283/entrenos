import { changeMember } from "@/lib/domain/groups";
import { manage, type PersonContext } from "../write";

async function edit(request: Request | null, context: PersonContext) {
  const { id } = await context.params;
  const newId = crypto.randomUUID();
  return manage(request, context, (state, group, fields, email) =>
    changeMember(state, group, email, request ? fields : null, newId, id));
}

export function PATCH(request: Request, context: PersonContext) {
  return edit(request, context);
}

export function DELETE(request: Request, context: PersonContext) {
  return edit(null, context);
}
