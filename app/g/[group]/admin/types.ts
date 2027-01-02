import { isBuiltIn, typeName } from "@/lib/domain/group-types";
import { GroupError } from "@/lib/domain/groups";
import type { GroupType } from "@/lib/domain/types";
import { es } from "@/lib/text/es";
import { en } from "@/lib/text/en";

export type TypeChange =
  | { action: "save"; id?: string; requestId?: string; name?: string; originalName?: string | null; originalPhoto?: string | null }
  | { action: "move" | "restore" | "hide"; id: string; index?: number };

export function editTypes(types: GroupType[], change: TypeChange, newId?: string, photo?: string) {
  const { id, action } = change;
  const other = { photo: null, ...types.find(type => type.id === "otro"), id: "otro", name: null, shown: true };
  const visible = types.filter(type => type.shown && type.id !== "otro");
  const hidden = types.filter(type => !type.shown && type.id !== "otro");

  const ordered = [...visible, other, ...hidden];
  const current = ordered.find(type => type.id === id);
  if (id !== undefined && !current) throw new GroupError("conflict", 409);
  if (action === "save") {
    if (current && photo && current.photo !== (change.originalPhoto ?? null)) throw new GroupError("conflict", 409);
    if (current && !isBuiltIn(current.id) && current.name !== change.originalName) throw new GroupError("conflict", 409);
    if (id && isBuiltIn(id) && change.name !== undefined) throw new GroupError("invalid");
    const name = id && isBuiltIn(id) ? null :
      typeof change.name === "string" ? change.name.trim().replace(/\s+/g, " ") : "";
    if (name !== null && (!name || name.length > 32)) throw new GroupError("missing");
    if (name && ordered.some(type => type.id !== id &&
      [es, en].some(t => typeName(type.id, types, t.types).localeCompare(name, "es", { sensitivity: "base" }) === 0))) {
      throw new GroupError("duplicateType");
    }
    if (current) return ordered.map(type => type === current
      ? { ...type, name, photo: photo ?? type.photo, lastSave: name === type.name ? type.lastSave : undefined } : type);
    if (!newId) throw new GroupError("invalid");
    visible.push({ id: newId, name, shown: true, photo: photo ?? null });
  } else {
    if (!current || id === "otro") throw new GroupError("invalid");
    if (action === "hide" && current.shown) {
      visible.splice(visible.indexOf(current), 1);
      hidden.push({ ...current, shown: false });
    } else if ((action === "restore" && !current.shown) || (action === "move" && current.shown)) {
      const source = current.shown ? visible : hidden;
      source.splice(source.indexOf(current), 1);
      const index = change.index ?? visible.length;
      if (!Number.isInteger(index) || index < 0) throw new GroupError("invalid");
      visible.splice(index, 0, { ...current, shown: true });
    } else throw new GroupError("conflict", 409);
  }
  return [...visible, other, ...hidden];
}
