import { expect, test } from "vitest";
import { addresses } from "./groups";

test.each([
  ["ana@example.test, beto@example.test\ncami@example.test", ["ana@example.test", "beto@example.test", "cami@example.test"]],
  ["Ana Pérez <Ana@example.test>", ["ana@example.test"]],
  ['"Pérez, Ana" <ana@example.test>, Beto <beto@example.test>; cami@example.test', ["ana@example.test", "beto@example.test", "cami@example.test"]],
  ["ana@example.test Beto <beto@example.test>", ["ana@example.test", "beto@example.test"]],
  ["<ana@example.test>", ["ana@example.test"]],
  ["Ana ana@example.test", ["ana", "ana@example.test"]],
  ["Ana <ana>", ["ana", "<ana>"]],
])("reads addresses as mail programs copy them: %s", (text, list) => {
  expect(addresses(text)).toEqual(list);
});
