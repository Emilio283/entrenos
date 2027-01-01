"use server";

import sharp from "sharp";
import { currentAccount } from "@/lib/access";
import { administers, canCreate, claimGroup, GroupError } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { HOME_GROUP, updateState } from "@/lib/state";
import { deletePhoto, writePhoto } from "@/lib/storage";
import { editTypes, type TypeChange } from "./types";

export async function changeType(groupId: string, change: TypeChange, upload?: FormData) {
  const account = await currentAccount();
  if (!account) return { error: "signed_out" };
  const { email } = account;
  const bootstrap = groupId === HOME_GROUP && canCreate(email, process.env.GROUP_CREATORS);
  const id = change.id ?? crypto.randomUUID();
  const file = upload?.get("photo");
  const photo = file ? crypto.randomUUID() : undefined;
  const path = (key: string) => "photos/" + key + ".jpg";
  let previous: string | null | undefined;
  let uploaded = false;

  function apply(state: State) {
    const group = state.groups.find(item => item.id === groupId);
    if (!group || !administers(state, group, email, bootstrap)) throw new GroupError("forbidden");
    const types = editTypes(group.types, change, id, photo);
    previous = group.types.find(type => type.id === id)?.photo;
    const next = { ...state, groups: state.groups.map(item => item === group ? { ...group, types } : item) };
    return bootstrap ? claimGroup(next, groupId, email) : next;
  }

  try {
    if (photo) {
      apply(account.state);
      if (change.action !== "save" || !(file instanceof Blob) || file.type !== "image/jpeg" || file.size > 950000) {
        throw new GroupError("invalidPhoto");
      }
      const bytes = await sharp(await file.arrayBuffer(), { limitInputPixels: 4000000 })
        .rotate().resize(960, 960, { fit: "inside", withoutEnlargement: true }).jpeg().toBuffer()
        .catch(() => { throw new GroupError("invalidPhoto"); });
      await writePhoto(path(photo), new Uint8Array(bytes).buffer);
      uploaded = true;
    }
    const saved = await updateState(apply);
    if (photo && previous && !saved.groups.some(g => g.types.some(type => type.photo === previous))) {
      await deletePhoto(path(previous)).catch(() => {});
    }
    return { id };
  } catch (error) {
    if (uploaded && photo && error instanceof GroupError) await deletePhoto(path(photo)).catch(() => {});
    return { error: error instanceof GroupError ? error.message : "failed" };
  }
}
