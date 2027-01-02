import { discardUnused } from "@/app/g/[group]/admin/changes";
import { bootstrapAdmin, creation, currentAccount, homeAwaitingLink } from "@/lib/access";
import { cleanPhoto } from "@/lib/clean-photo";
import { groupPhotos, groupPicture } from "@/lib/domain/group-types";
import { addPeople, administers, createGroup, GroupError, type Fields } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { groupsOf, membersOf } from "@/lib/domain/visibility";
import { typePhoto } from "@/lib/photo-size";
import { writePhoto } from "@/lib/storage";
import { write } from "./[group]/people/write";

export async function GET() {
  const account = await currentAccount();
  if (!account) return Response.json({ error: "signed_out" }, { status: 401 });
  const { state, email } = account;
  const groups = groupsOf(state, email);
  if (!groups.length) return Response.json({ error: "forbidden" }, { status: 403 });
  return Response.json({
    creation: creation(state, email),
    groups: groups.map(group => ({
      id: group.id, name: group.name, photo: groupPicture(group), members: membersOf(state, group.id),
      admin: administers(state, group, email, bootstrapAdmin(group.id, email)),
    })),
  });
}

async function upload(request: Request) {
  const form = await request.formData().catch(() => undefined);
  const file = form?.get("photo");
  const fields = { name: form?.get("name"), emails: form?.get("emails") };
  if (!(file instanceof Blob) || file.type !== "image/jpeg" || file.size > typePhoto.bytes) return { fields };
  const bytes = await cleanPhoto(await file.arrayBuffer(), typePhoto).catch(() => undefined);
  return { fields, bytes: bytes && new Uint8Array(bytes).buffer };
}

export async function POST(request: Request) {
  const id = crypto.randomUUID();
  const person = crypto.randomUUID();
  const create = (state: State, email: string, { name, emails }: Fields, photo?: string) => {
    if (homeAwaitingLink(state, email)) throw new GroupError("forbidden", 403);
    const next = createGroup(state, email, name, id, person, photo);
    return emails ? addPeople(next, next.groups.find(group => group.id === id)!, email, emails, person) : next;
  };
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data"))
    return write(request, (state, email, fields) => create(state, email, fields, groupPhotos.find(photo => photo === fields.photo)), { create: id });

  const account = await currentAccount();
  if (!account) return Response.json({ error: "signed_out" }, { status: 401 });
  const { fields, bytes } = await upload(request);
  if (!bytes) return Response.json({ error: "invalidPhoto" }, { status: 400 });
  const photo = crypto.randomUUID();
  try {
    create(account.state, account.email, fields);
  } catch (error) {
    if (error instanceof GroupError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
  await writePhoto("photos/" + photo + ".jpg", bytes);
  const response = await write(new Request(request.url, { method: "POST", body: JSON.stringify(fields) }),
    (state, email, next) => create(state, email, next, photo), { create: id })
    .catch(async error => { await discardUnused(photo); throw error; });
  if (!response.ok) await discardUnused(photo);
  return response;
}
