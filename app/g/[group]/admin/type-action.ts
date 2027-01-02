"use server";

import { discardUnused, remember, saveKey, undoWindow } from "@/app/g/[group]/admin/changes";
import { after } from "next/server";
import { cleanPhoto } from "@/lib/clean-photo";
import { typePhoto } from "@/lib/photo-size";
import { bootstrapAdmin, currentAccount } from "@/lib/access";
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
  let lastSave: string | undefined;
  let repeat: string | undefined;
  let previous: string | null | undefined;
  let uploaded = false;

  function apply(state: State) {
    const group = state.groups.find(item => item.id === groupId);
    if (!group || !administers(state, group, email, bootstrap)) throw new GroupError("forbidden");
    repeat = lastSave && group.types.find(type => type.shown && type.lastSave === lastSave)?.id;
    if (repeat) return state;
    const types = editTypes(group.types, change, id, photo);
    if (lastSave) types.find(type => type.id === id)!.lastSave = lastSave;
    previous = group.types.find(type => type.id === id)?.photo;
    const next = { ...state, groups: state.groups.map(item => item === group ? { ...group, types } : item) };
    return bootstrap ? claimGroup(next, groupId, email) : next;
  }

  try {
    if (file && (change.action !== "save" || !(file instanceof Blob) || file.type !== "image/jpeg" || file.size > typePhoto.bytes)) {
      throw new GroupError("invalidPhoto");
    }
    const input = file instanceof Blob ? await file.arrayBuffer() : undefined;
    if (change.action === "save") {
      const fields = [email, change.id, change.originalPhoto, change.originalName, change.name];
      if (change.requestId) fields.push(change.requestId);
      lastSave = saveKey(fields, input);
    }
    if (photo && input) {
      apply(account.state);
      if (repeat) return { id: repeat };
      const bytes = await cleanPhoto(input, typePhoto).catch(() => undefined);
      if (!bytes) throw new GroupError("invalidPhoto");
      await writePhoto(path(photo), new Uint8Array(bytes).buffer);
      uploaded = true;
    }
    const undo = crypto.randomUUID();
    await updateState(state => {
      const next = apply(state);
      return next === state ? state : remember(state, next, groupId, email, undo);
    });
    if (repeat) {
      if (photo) await discardUnused(photo);
      return { id: repeat };
    }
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
