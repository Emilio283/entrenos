import { expect, test } from "vitest";
import { standardTypes } from "@/lib/domain/group-types";
import { editTypes } from "./types";

test("custom types keep their id and picture, Other stays last", () => {
  const types = editTypes(standardTypes, { action: "save", name: "  Rock   climbing " }, "custom", "image");
  expect(types.at(-2)).toEqual({ id: "custom", name: "Rock climbing", photo: "image", shown: true });
  const renamed = editTypes(types, { action: "save", id: "custom", name: "Boulder", originalName: "Rock climbing" });
  expect(renamed.at(-2)).toMatchObject({ name: "Boulder", id: "custom", photo: "image" });
  expect(renamed.at(-1)?.id).toBe("otro");
  expect(() => editTypes(types, { action: "save", name: "GYM" }, "x")).toThrow("duplicateType");
  expect(() => editTypes(types, { action: "hide", id: "otro" })).toThrow();
  expect(() => editTypes(types, { action: "move", id: "otro", index: 1 })).toThrow();
  expect(() => editTypes(types, { action: "save", id: "gym", name: "Foo" })).toThrow();
});

test("hide retains history and restoring can undo the position", () => {
  const moved = editTypes(standardTypes, { action: "move", id: "cardio", index: 0 });
  expect(moved[0].id).toBe("cardio");
  const hidden = editTypes(moved, { action: "hide", id: "cardio" });
  expect(hidden.find(type => type.id === "cardio")?.shown).toBe(false);
  expect(() => editTypes(hidden, { action: "save", name: "Cárdio" }, "x")).toThrow("duplicateType");
  expect(editTypes(hidden, { action: "restore", id: "cardio", index: 0 })).toEqual(moved);
  expect(editTypes(hidden, { action: "restore", id: "cardio" }).at(-2)?.id).toBe("cardio");
});

test("Other can receive a picture even when added by the fallback", () => {
  expect(editTypes([], { action: "save", id: "otro" }, undefined, "img")).toEqual([
    { id: "otro", name: null, photo: "img", shown: true },
  ]);
});

test("a photo save cannot overwrite a newer custom name", () => {
  const types = editTypes(standardTypes, { action: "save", name: "New" }, "custom");
  expect(() => editTypes(types, { action: "save", id: "custom", name: "Old", originalName: "Old" },
    undefined, "picture")).toThrow("conflict");
});
