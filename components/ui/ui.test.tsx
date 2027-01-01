import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Faces } from "./faces";
import { Menu, menuIndex } from "./menu";
import { Button } from "./button";
import { changedDigits, FlipNumber } from "./flip-number";

describe("shared controls", () => {
  it("hides empty menus and face stacks", () => {
    expect(render(<Menu items={[]} label="Actions" />)).toBe("");
    expect(render(<Faces people={[]} />)).toBe("");
  });

  it("shows up to three faces and counts the rest", () => {
    const people = Array.from("ABCDE", name => ({ name, id: name, joined: true, photo: null }));
    const stack = render(<Faces people={people} />);
    expect(stack.match(/<svg/g)).toHaveLength(3);
    expect(stack).toContain('width="30"');
    expect(stack).toContain("+2");
    expect(render(<Faces people={people} size={34} />)).toContain('width="34"');
    expect(render(<Faces people={people.slice(0, 3)} />)).not.toContain("+0");
  });

  it("keeps a formatted accessible total and a tile per digit", () => {
    const score = render(<FlipNumber value={122} tiles />);
    expect(score).toContain('aria-label="122"');
    expect(score.match(/<span/g)).toHaveLength(3);
  });

  it("wraps arrow navigation and jumps to either end", () => {
    expect(menuIndex("ArrowDown", 2, 3)).toBe(0);
    expect(menuIndex("ArrowUp", 0, 3)).toBe(2);
    expect(menuIndex("Home", 1, 3)).toBe(0);
    expect(menuIndex("End", 1, 3)).toBe(2);
    expect(menuIndex("Enter", 1, 3)).toBeUndefined();
  });

  it("preserves button overrides and formats totals", () => {
    expect(render(<Button />)).toContain('type="button"');
    expect(render(<Button type="submit" />)).toContain('type="submit"');
    expect(render(<FlipNumber value={12345} />)).toContain("12,345");
  });
});

it("flips only changed places on an increment, including a carry", () => {
  expect(changedDigits(122, 122)).toEqual([]);
  expect(changedDigits(122, 123)).toEqual([0]);
  expect(changedDigits(199, 200)).toEqual([0, 1, 2]);
  expect(changedDigits(9, 10)).toEqual([0, 1]);
  expect(changedDigits(10, 9)).toEqual([]);
  expect(render(<FlipNumber value={122} tiles />)).not.toContain("data-flip");
});
