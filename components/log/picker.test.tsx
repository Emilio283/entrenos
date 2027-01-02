import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { Picker } from "./picker";

vi.mock("@/components/group/context", () => ({
  useGroup: () => ({
    id: "g", me: { id: "me" }, members: [{ id: "friend", name: "Ana" }],
    types: ["gym", "otro"].map(id => ({ id, own: true, shown: true })),
  }),
}));

function picker(editing: boolean) {
  return renderToStaticMarkup(<Picker input={{ current: null }} draft={{
    id: "w", type: "gym", people: ["me", "friend"], once: true, photo: new Blob(),
  }} saving={!editing} original={editing ? "gym" : undefined} locked={false}
    cancel={vi.fn()} toggle={vi.fn()} update={vi.fn()} choose={vi.fn()} replace={vi.fn()}/>);
}

it("announces only the saving type and keeps the selected face and privacy switch", () => {
  const html = picker(false);
  expect(html.match(/aria-busy="true"/g)).toHaveLength(1);
  expect(html).toContain("Saving…");
  expect(html).toMatch(/aria-label="Ana" aria-pressed="true"/);
  expect(html).not.toContain("lucide-check");
  expect(html).toContain('role="switch" aria-checked="true"');
});

it("selects one type without saving while editing", () => {
  const html = picker(true);
  expect(html).not.toContain("Saving…");
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
  expect(html.match(/aria-pressed="false"/g)).toHaveLength(1);
});

it("uses the large one-time switch for new and saved workouts", () => {
  expect(picker(false)).toContain("data-large");
  expect(picker(true)).toContain("data-large");
});
