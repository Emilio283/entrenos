import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { TypeList } from "./type-list";
import type { Move } from "./sorting";

const { save, refresh, move, transition, update } = vi.hoisted(() => ({
  update: vi.fn(), save: vi.fn(), refresh: vi.fn(), move: vi.fn(), transition: vi.fn((work: () => void) => work()),
}));
vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => [initial, Array.isArray(initial) ? (apply: (rows: Move[]) => Move[]) => move(apply([])[0]) : update],
  useTransition: () => [true, transition],
}));
vi.mock("@/components/ui/use-refresh", () => ({ useRefresh: () => refresh }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({ undoGroup: vi.fn() }));
vi.mock("@/app/g/[group]/admin/type-action", () => ({ changeType: save }));
vi.mock("./sorting", async importOriginal => ({
  ...await importOriginal<typeof import("./sorting")>(),
  lift: (_: unknown, __: unknown, finish: (to: number, positions: Map<HTMLElement, number>) => void) => {
    drop = to => finish(to, new Map());
    return () => {};
  },
}));

let drop: (to: number) => void;
type Grip = { children?: ReactNode; onKeyDown?: (e: object) => void };

function grips(node: ReactNode): Grip[] {
  return Children.toArray(node).flatMap(child =>
    !isValidElement<Grip>(child) ? [] : child.props.onKeyDown ? [child.props] : grips(child.props.children));
}

test.each([true, false])("two drags update immediately and save in order, first failed=%s", async failed => {
  const types = ["a", "b", "c", "otro"].map(id => ({ id, name: id, photo: null, shown: true }));
  let buttons: Grip[] = [];
  function Page() {
    buttons = grips(TypeList({ group: "g", types }));
    return null;
  }
  vi.clearAllMocks();
  const first = Promise.withResolvers<{ error?: string }>();
  save.mockReturnValueOnce(first.promise).mockResolvedValueOnce({});
  renderToStaticMarkup(<Page />);
  const moves: Move[] = [{ id: "a", index: 1 }, { id: "c", index: 0 }];
  for (const { id, index } of moves) {
    buttons[types.findIndex(type => type.id === id)].onKeyDown!({
      key: " ", currentTarget: { isConnected: true }, preventDefault: vi.fn(),
    });
    expect(update).toHaveBeenLastCalledWith("");
    drop(index);
  }
  expect(move.mock.calls.map(([change]) => change)).toEqual(moves);
  await Promise.resolve();
  expect(save).toHaveBeenCalledOnce();
  update.mockClear();
  first.resolve(failed ? { error: "failed" } : {});
  expect(transition).not.toHaveBeenCalled();
  await new Promise(resolve => setImmediate(resolve));
  expect(save.mock.calls.map(([, change]) => change)).toEqual(moves.map(m => ({ ...m, action: "move" })));
  expect(refresh).toHaveBeenCalledTimes(failed ? 1 : 2);
  if (failed) expect(update).toHaveBeenCalledExactlyOnceWith("Couldn’t save. Try again.");
  else expect(update).not.toHaveBeenCalled();
});

test("long type lists keep every row and search on the page", () => {
  const types = [...Array.from({ length: 9 }, (_, i) => "Type " + i), "Football", "Remo", "otro"]
    .map(id => ({ id, name: id, photo: null, shown: true }));
  const html = renderToStaticMarkup(<TypeList group="g" types={types} />);
  expect(html).toContain('type="search"');
  expect(html.match(/aria-keyshortcuts=/g)).toHaveLength(types.length - 1);
  expect(html).toContain(">otro</span>");
  expect(html).not.toContain("scroll");
});
