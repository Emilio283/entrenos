import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { GroupChooser, needsList } from "./group-chooser";

const groups = ["Los del gym", "Escalada domingo", "Parque Rodó", "Piscina"]
  .map((name, i) => ({ name, id: String(i) }));

function markup(count: number, selected: string, expanded = false) {
  return renderToStaticMarkup(<GroupChooser groups={groups.slice(0, count)} selected={selected}
    choose={vi.fn()} expanded={expanded} onExpand={vi.fn()} />);
}

it("reserves the same bold labels in the same grid cells before and after choosing", () => {
  for (const count of [2, 3, 4]) {
    const render = (id: string) => markup(count, id, count > 3)
      .replace(/aria-pressed="(true|false)"/g, "")
      .match(/<button[^>]*data-label="[^"]+"[^>]*>.*?<\/button>/g);
    const initial = render("0");
    expect(initial).toHaveLength(count);
    for (const group of groups.slice(0, count)) {
      expect(initial).toContainEqual(expect.stringContaining('data-label="'+group.name+'"'));
      expect(render(group.id)).toEqual(initial);
    }
  }
});

it("shows a single name, folds on overflow or four groups, and fits an exact width", () => {
  expect(markup(1, "0")).toContain("Los del gym");
  expect(markup(1, "0")).not.toContain("<button");
  expect(needsList(2, 220, 220)).toBe(false);
  expect(needsList(2, 221, 220)).toBe(true);
  expect(needsList(4, 200, 280)).toBe(true);
  expect(markup(4, "0")).toContain('aria-expanded="false"');
});
