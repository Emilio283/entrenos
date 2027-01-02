import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { createdGroup, focusCreatedGroup } from "./created";
import { GroupList } from "../dashboard/sidebar";
import { PhoneHeader } from "../group/header";
import { PeopleLink } from "../group/people-link";

vi.mock("@/app/g/[group]/admin/actions", () => ({}));
vi.mock("../group/context", () => ({
  useGroup: () => ({ id: "new", name: "New", me: { id: "me" }, members: [] }),
}));

afterEach(() => vi.unstubAllGlobals());

it.each(["phone", "desktop"])("focuses the created group once and puts it first without reordering the other rows on %s", view => {
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
  const groups = ["new", "b", "a"].map(id => ({ id, name: id, photo: null }));
  const focus = vi.fn();
  function Visit() {
    const header = view === "phone" ? PhoneHeader({}) : PeopleLink();
    const link = view === "phone" ? header.props.children[0] : header;
    link.props.ref({ focus });
    return null;
  }
  createdGroup("new");
  focusCreatedGroup("b", { focus });
  renderToStaticMarkup(<Visit />);
  renderToStaticMarkup(<Visit />);
  expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  const html = renderToStaticMarkup(<GroupList menu={{ groups, creation: "none" }} place="home" limit={3} />);
  expect(html).toMatch(/title="new"[^>]*aria-current="page".*title="b".*title="a"/);
});

it("keeps the approved reserved lines, field sizes, address weight and shared button corners", () => {
  const css = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const wizard = css("./wizard.module.css");
  expect(wizard).toMatch(/\.wizard textarea \{ min-height: 124px/);
  expect(wizard).toMatch(/\.problem, .wizard .quota \{ margin: 0;/);
  expect(wizard).toMatch(/\.problem\[data-reserve\] \{[^}]*min-height: 38px/);
  expect(wizard).toMatch(/\.wizard label,[^}]*font-weight: 600/);
  expect(css("../ui/field.module.css")).toContain("font: 400 16px");
  expect(css("./people-block.module.css")).toMatch(/\.line \{[^}]*font-weight: 400/);
  expect(css("../../app/styles/entry.css")).not.toMatch(/\.brand-state :is\([^)]*button\)[^{]*\{[^}]*border-radius/);
});
