import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import { editWorkout, RequestError } from "@/lib/client/workouts";
import { LanguageProvider } from "@/components/language";
import type { Post } from "@/lib/domain/posts";
import { Editor } from "./editor";
import { Picker } from "./picker";

const hooks = vi.hoisted(() => ({ index: 0, values: [] as unknown[] }));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useState(initial: unknown) {
    const i = hooks.index++;
    if (!(i in hooks.values)) hooks.values[i] = typeof initial === "function" ? initial() : initial;
    return [hooks.values[i], (next: unknown) => {
      hooks.values[i] = typeof next === "function" ? next(hooks.values[i]) : next;
    }];
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/lib/client/workouts", async original => ({
  ...await original<typeof import("@/lib/client/workouts")>(), editWorkout: vi.fn(),
}));
vi.mock("@/components/group/context", () => ({ useGroup: () => ({
  id: "g", members, me: members[0], types: [], today: post.date,
}) }));

const members = ["Me", "Ana", "Bea"].map(name => ({ name, id: name, photo: null, joined: true }));
const post: Post = {
  id: "w", date: "2027-01-01", createdAt: "", type: "gym", mine: true,
  people: members.map(p => p.id), notes: [],
  photos: [{ by: "Ana", id: "photo", once: true, opened: false, seenBy: [] }],
};
const onBack = vi.fn();
const onSaved = vi.fn();

type Action = {
  children?: ReactNode; label?: string; "aria-label"?: string; "aria-pressed"?: boolean;
  disabled?: boolean; onClick?: () => void | Promise<void>;
};

function render(language: "en" | "es" = "en") {
  hooks.index = 0;
  const buttons = new Map<string, Action>();
  function collect(node: ReactNode) {
    Children.forEach(node, child => {
      if (!isValidElement<Action>(child)) return;
      if (child.type === Picker) return collect(Picker(child.props as Parameters<typeof Picker>[0]));
      const props = child.props;
      if (props.onClick) buttons.set(props["aria-label"] ?? props.label ?? String(props.children), props);
      collect(props.children);
    });
  }
  function Form() {
    const editor = Editor({ post, posts: [post], onBack, onSaved, onDeleted: vi.fn() });
    collect(editor);
    return editor;
  }
  const html = renderToStaticMarkup(<LanguageProvider language={language} theme={null}><Form /></LanguageProvider>);
  return { html, button: (name: string) => buttons.get(name)! };
}

beforeEach(() => {
  hooks.values = [];
  vi.clearAllMocks();
});

test("without a photo removal is immediate and closing discards the edit", () => {
  render().button("Bea").onClick!();
  const form = render();
  expect(form.button("Bea")["aria-pressed"]).toBe(false);
  expect(form.html).not.toContain("Their photo will be deleted.");
  form.button("Back").onClick!();
  expect(onBack).toHaveBeenCalledOnce();
  expect(editWorkout).not.toHaveBeenCalled();
  expect(post.people).toContain("Bea");
});

test("the inline question cancels without changing the selection, and confirmation alone does not save", () => {
  render("es").button("Ana").onClick!();
  const question = render("es");
  expect(question.html).toContain("Se borra su foto.");
  expect(question.html).not.toContain("<dialog");
  expect(question.button("Guardar").disabled).toBe(true);
  question.button("Cancelar").onClick!();
  expect(render().button("Ana")["aria-pressed"]).toBe(true);
  render().button("Ana").onClick!();
  expect(render().html).toContain("Their photo will be deleted.");
  render().button("Remove").onClick!();
  expect(render().button("Ana")["aria-pressed"]).toBe(false);
  render().button("Back").onClick!();
  expect(editWorkout).not.toHaveBeenCalled();
  expect(post.photos).toHaveLength(1);
});

test("a failed save shows the alert next to Save and keeps the confirmed edit for retry", async () => {
  const saved = { ...post, people: ["Me", "Bea"], photos: [] };
  vi.mocked(editWorkout).mockRejectedValueOnce(new RequestError("network")).mockResolvedValueOnce(saved);
  render().button("Ana").onClick!();
  render().button("Remove").onClick!();
  await render().button("Save").onClick!();
  const failed = render();
  expect(failed.html.match(/role="alert"/g)).toHaveLength(1);
  expect(failed.html).toMatch(/<p role="alert">Couldn’t save[^<]*<\/p><button[^>]*>Save<\/button>/);
  expect(failed.button("Ana")["aria-pressed"]).toBe(false);
  expect(onSaved).not.toHaveBeenCalled();
  await failed.button("Save").onClick!();
  expect(editWorkout).toHaveBeenCalledWith("g", "w", expect.objectContaining({
    remove: ["Ana"], removePhotos: ["photo"],
  }), "Me");
  expect(onSaved).toHaveBeenCalledWith(saved, null);
});
