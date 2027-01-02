import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { claim, submitOnce } from "../ui/disclosure";
import { Confirm, canConfirm, destination, successors } from "./decision";

const me = { id: "a", name: "Ana", admin: true, self: true, joined: true, email: null, photo: null };
const other = { ...me, id: "b", name: "Bea", admin: false, self: false };
const pending = { ...other, id: "c", joined: false };
const invited = { ...other, id: "d", invitation: "token" };

test("stepping down keeps membership and never offers to undo a departure", () => {
  expect(destination("demote", true, "/g/gym", "token")).toBe("/g/gym/admin?view=people");
  expect(destination("demote", false, "/g/gym", "token")).toBeUndefined();
  expect(destination("leave", true, "/g/gym", "token")).toBe("/?groups=1&undo=token");
  expect(destination("destroy", false, "/g/gym", "token")).toBe("/?groups=1&undo=token");
});

test("the successor question starts on its own line below the title", () => {
  const html = render(<Confirm decision={{ action: "demote", person: me }} people={[me, other]}
    name="Gym" busy={false} error="" run={vi.fn()} close={vi.fn()} />);
  expect(html).toContain("</strong><p><label>Who’ll be the new admin?");
});

test("only a last admin must choose a current member who entered", () => {
  const choices = successors(me, [me, other, pending, invited]);
  expect(choices).toEqual([other]);
  expect(successors({ ...me, admin: false }, [other])).toBeUndefined();
  expect(successors(me, [{ ...other, admin: true }])).toBeUndefined();
  expect(canConfirm(choices, "")).toBe(false);
  expect(canConfirm(choices, "d")).toBe(false);
  expect(canConfirm(choices, "b")).toBe(true);
  expect(canConfirm([], "b")).toBe(false);
  expect(canConfirm(undefined, "")).toBe(true);
});

test("the question stays in the row and blocks leaving without a replacement", () => {
  const html = render(<Confirm decision={{ action: "leave", person: me }} people={[me,pending,invited]}
    name="Gym" busy={false} error="" run={vi.fn()} close={vi.fn()} />);
  expect(html).not.toContain("<dialog");
  expect(html).toContain("Someone else must join");
  expect(html).toMatch(/disabled=""[^>]*>Leave/);
  expect(html).toContain("Cancel");
});

test("group deletion requires the exact name including case and whitespace", () => {
  for (const text of ["", "gym", " Gym", "Gym "]) expect(canConfirm(undefined, text, "Gym")).toBe(false);
  expect(canConfirm(undefined, "Gym", "Gym")).toBe(true);
});

test("only one question can own focus and a double press submits once", async () => {
  const first = vi.fn();
  const release = claim(first);
  const second = claim(vi.fn());
  expect(first).toHaveBeenCalledOnce();
  release?.();
  second?.();
  const run = vi.fn();
  const lock = { current: false };
  await Promise.all([submitOnce(lock, run), submitOnce(lock, run)]);
  expect(run).toHaveBeenCalledOnce();
});
