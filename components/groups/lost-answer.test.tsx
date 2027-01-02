import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { TypeList } from "./type-list";
import { Editor } from "./editor";
import { usePreferences } from "../people/use-preferences";
import { createGroup, savePreferences } from "@/lib/domain/groups";

const { update, tasks, action } = vi.hoisted(() => ({
  update: vi.fn(), tasks: [] as Promise<void>[], action: vi.fn(),
}));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useState: (initial: unknown) => [initial === undefined ? null : initial, update],
  useTransition: () => [false, (work: () => Promise<void>) => tasks.push(work())],
}));
vi.mock("@/app/g/[group]/admin/type-action", () => ({ changeType: action }));
vi.mock("@/app/g/[group]/admin/actions", () => ({}));
vi.mock("@/components/ui/use-refresh", () => ({ useRefresh: () => vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  tasks.length = 0;
});

it.each(["add type", "rename type", "rename group", "rename person"])("%s distinguishes a lost answer from offline and refused saves", async operation => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  const type = operation.endsWith("type");
  let submit!: () => void;
  function Form() {
    const preferences = usePreferences();
    if (type) {
      const list = TypeList({ group: "g", types: [] });
      const editor = list.props.children.at(-2).props.children;
      submit = () => editor.props.run({ action: "save", name: "Run", id: operation === "rename type" ? "a" : undefined });
    } else if (operation === "rename group") {
      const form = Editor({ group: "g", rename: "Club", close: vi.fn() }).props.children;
      submit = () => tasks.push(form.props.onSubmit({ preventDefault: vi.fn() }));
    } else {
      submit = () => preferences.save({ name: "Ana" });
    }
    return null;
  }
  renderToStaticMarkup(<Form />);
  for (const outcome of ["lost", "offline", 403, 500, "retry"]) {
    vi.stubGlobal("navigator", { onLine: outcome !== "offline" });
    const send = type ? action : request;
    if (typeof outcome === "number") {
      const error = outcome === 403 ? "forbidden" : "failed";
      send.mockResolvedValueOnce(type ? { error } : Response.json({ error }, { status: outcome }));
    } else if (outcome === "retry") send.mockResolvedValueOnce(type ? { id: "a" } : Response.json({}));
    else send.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    update.mockClear();
    submit();
    await Promise.all(tasks);
    const unknown = operation === "rename person" ? "uncertain" : "We couldn’t confirm the save.";
    const refused = operation === "rename person" ? true : "Couldn’t save. Try again.";
    if (outcome === "lost") expect(update).toHaveBeenCalledWith(unknown);
    else expect(update).not.toHaveBeenCalledWith(unknown);
    if (outcome === "retry") expect(update).not.toHaveBeenCalledWith(refused);
    else if (outcome !== "lost") expect(update).toHaveBeenCalledWith(refused);
  }
});

it("retrying a stored name makes no second change", () => {
  const email = "ana@example.test";
  const state = createGroup({ people: [], groups: [], workouts: [] }, email, "Club", "g", "ana");
  const saved = savePreferences(state, email, { name: "Ana" });
  expect(savePreferences(saved, email, { name: "Ana" })).toBe(saved);
  expect(savePreferences(saved, email, { name: "Ana", theme: "dark" }).people[0].theme).toBe("dark");
});
