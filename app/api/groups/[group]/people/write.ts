import { requireAdmin } from "@/lib/access";
import { administers, canCreate, claimGroup, GroupError, type Fields } from "@/lib/domain/groups";
import type { State, Group } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { HOME_GROUP, updateState } from "@/lib/state";

export type Context = { params: Promise<{ group: string }> };
export type PersonContext = { params: Promise<{ group: string; id: string }> };

export async function write(request: Request | null, change: (state: State, email: string, fields: Fields) => State,
  options: { group?: string; create?: string } = {}) {
  try {
    const session = await getSession();
    if (!session) throw new GroupError("signed_out", 401);
    const { email } = session;
    if (options.create && !canCreate(email, process.env.GROUP_CREATORS)) throw new GroupError("forbidden", 403);
    if (options.group) await requireAdmin(options.group, "route");
    const fields = request ? await request.json().catch(() => null) : {};
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw new GroupError("invalid");
    await updateState(state => change(state, email, fields));
    return Response.json({ id: options.create });
  } catch (error) {
    if (error instanceof Error && "status" in error && typeof error.status === "number") {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function manage(request: Request | null, context: Context,
  change: (state: State, group: Group, fields: Fields, email: string) => State) {
  const { group } = await context.params;
  return write(request, (state, email, fields) => {
    const target = state.groups.find(item => item.id === group);
    const bootstrap = group === HOME_GROUP && canCreate(email, process.env.GROUP_CREATORS);
    if (!target || !administers(state, target, email, bootstrap)) throw new GroupError("forbidden", 403);
    const next = change(state, target, fields, email);
    return bootstrap && !target.admins.length ? claimGroup(next, group, email) : next;
  }, { group });
}
