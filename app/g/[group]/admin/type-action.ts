"use server";

import { bootstrapAdmin, discardUnused, remember, undoWindow } from "@/app/g/[group]/admin/changes";
import { after } from "next/server";
import sharp from "sharp";
import { currentAccount } from "@/lib/access";
import { administers, claimGroup, GroupError } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { updateState } from "@/lib/state";
import { writePhoto } from "@/lib/storage";
import { editTypes, type TypeChange } from "./types";

export async function changeType(groupId: string, change: TypeChange, upload?: FormData) {
  const account = await currentAccount();
  if (!account) return { error: "signed_out" };
  const { email } = account;
  const bootstrap = bootstrapAdmin(groupId, email);
  if (!change || typeof change !== "object" || !["save", "hide", "restore", "move"].includes(change.action) ||
    (change.id !== undefined && (typeof change.id !== "string" || !change.id)) ||
    (upload !== undefined && !(upload instanceof FormData))) return { error: "invalid" };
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
    const undo = crypto.randomUUID();
    await updateState(state => remember(state, apply(state), groupId, email, undo));
    if (photo && previous) {
      const replaced = previous;
      after(async () => {
        await new Promise(resolve => setTimeout(resolve, undoWindow));
        await discardUnused(replaced);
      });
    }
    return { id, undo };
  } catch (error) {
    if (uploaded && photo) await discardUnused(photo);
    return { error: error instanceof GroupError ? error.message : "failed" };
  }
}
