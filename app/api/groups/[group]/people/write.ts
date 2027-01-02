import { remember, receipt } from "@/app/g/[group]/admin/changes";
import { bootstrapAdmin, requireAdmin } from "@/lib/access";
import { administers, canCreate, claimGroup, GroupError, type Fields } from "@/lib/domain/groups";
import type { State, Group } from "@/lib/domain/types";
import { getSession } from "@/lib/session";
import { updateState } from "@/lib/state";

export type Context = { params: Promise<{ group: string }> };
export type PersonContext = { params: Promise<{ group: string; id: string }> };

export async function write(request: Request | null, change: (state: State, email: string, fields: Fields) => State,
  options: { group?: string; create?: string } = {}) {
  try {
    const session = options.group ? await requireAdmin(options.group, "route") : await getSession();
    if (!session) throw new GroupError("signed_out", 401);
    const { email } = session;
    if (options.create && !canCreate(email, process.env.GROUP_CREATORS)) throw new GroupError("forbidden", 403);
    const raw = await request?.text();
    let fields;
    try {
      fields = raw === undefined || (!raw && request?.method === "DELETE") ? {} : JSON.parse(raw);
    } catch {
      throw new GroupError("invalid");
    }
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw new GroupError("invalid");
    const token = crypto.randomUUID();
    let share: string | undefined;
    const saved = await updateState(state => {
      const next = change(state, email, fields);
      const group = options.group ?? options.create;
      const previous = state.groups.find(g => g.id === group)?.invitations;
      share = next.groups.find(g => g.id === group)?.invitations?.find(i =>
        !previous?.some(p => p.id === i.id) && !next.people.find(p => p.id === i.person)?.name)?.id;
      if (options.group && fields.originalEmail === null && typeof fields.email === "string") {
        const address = fields.email.trim().toLowerCase();
        const assigned = next.people.find(p => p.email === address && !p.joined);
        if (assigned && state.people.some(p => p.id === assigned.id && p.email === null)) share = assigned.id;
      }
      return options.group && next !== state ? remember(state, next, options.group, email, token) : next;
    });
    return Response.json({ id: options.create, share, undo: receipt(saved, token)?.token });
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
    const bootstrap = bootstrapAdmin(group, email);
    if (!target || !administers(state, target, email, bootstrap)) throw new GroupError("forbidden", 403);
    const next = change(state, target, fields, email);
    return bootstrap && !target.admins.length ? claimGroup(next, group, email) : next;
  }, { group });
}
