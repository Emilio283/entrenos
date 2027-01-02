import { expect, it } from "vitest";
import { forget, place } from "./undo";

const undo = () => {};
const row = (id: string, index: number, back?: boolean) => ({ id, index, text: id, undo, back });
const show = (items: string[], gone: Parameters<typeof forget>[0]) =>
  place(items, gone, item => item).map(entry => entry.gone ? "(" + entry.gone.id + ")" : entry.item);

it("keeps the place of what disappeared, before and after the list is read again", () => {
  expect(show(["a", "b", "c"], [row("b", 1)])).toEqual(["a", "(b)", "c"]);
  expect(show(["a", "c"], [row("b", 1)])).toEqual(["a", "(b)", "c"]);
});

it("gives two in a row their own place, whichever closes first", () => {
  const gone = [row("c", 2), row("b", 1)];
  expect(show(["a", "d"], gone)).toEqual(["a", "(b)", "(c)", "d"]);
  expect(show(["a", "d"], forget(gone, "b"))).toEqual(["a", "(c)", "d"]);
  expect(show(["a", "d"], forget(gone, "c"))).toEqual(["a", "(b)", "d"]);
});

it("waits for the restored row before it gives up its place", () => {
  const gone = [row("c", 2), row("b", 1, true)];
  expect(show(["a", "d"], gone)).toEqual(["a", "(b)", "(c)", "d"]);
  expect(show(["a", "b", "d"], gone)).toEqual(["a", "b", "(c)", "d"]);
  expect(show(["a", "b", "d"], forget(gone, "b"))).toEqual(["a", "b", "(c)", "d"]);
});
