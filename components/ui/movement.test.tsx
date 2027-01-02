import { Sheet } from "./sheet";
import { renderToStaticMarkup as render } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { Pencil, Trash2, UserMinus, X } from "lucide-react";
import { menuRows } from "./menu";
import { motion, reducedMotion } from "./motion";
import { Button } from "./button";
import { IconButton } from "./icon-button";
import { FlipNumber } from "./flip-number";
import { Switch } from "./switch";
import { Confirmation } from "./confirmation";
import { claim, submitOnce } from "./disclosure";

afterEach(() => vi.unstubAllGlobals());

it("reads CSS timing on demand and honors a live preference change", () => {
  const preference = { matches: false };
  vi.stubGlobal("matchMedia", () => preference);
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (key: string) => key === "--touch" ? " 80ms" : key === "--hinge" ? ".28s" : key === "--surface" ? "280ms" : key === "--press" ? " ease-in " : "ease-out",
  }));
  expect(motion("touch")).toEqual({ duration: 80, easing: "ease-in" });
  expect(motion("touch", "arrive").easing).toBe("ease-out");
  expect(motion("hinge").duration).toBe(280);
  expect(motion("surface").duration).toBe(280);
  preference.matches = true;
  expect(reducedMotion()).toBe(true);
  expect(motion("touch").duration).toBe(0);
});

it("reserves the choice label and exposes a checked switch", () => {
  const choice = (pressed: boolean) => render(<Button kind="choice" aria-pressed={pressed}>English</Button>);
  expect(choice(false)).toContain('data-label="English"');
  expect(choice(false).replace("false", "true")).toBe(choice(true));
  const toggle = render(<Switch label="Private" checked onChange={vi.fn()} />);
  expect(toggle).toContain('role="switch"');
  expect(toggle).toContain('aria-checked="true"');
});

it("disables pending controls while keeping the original width and accessible action", () => {
  const button = render(<Button busyLabel="Saving">Save</Button>);
  expect(button).toMatch(/aria-hidden="true">Save<\/span>/);
  expect(button).toMatch(/data-button="label" aria-hidden="false".*>Saving<\/span>/);
  const icon = render(<IconButton icon={X} label="Save" busyLabel="Saving" />);
  expect(icon).toContain('aria-label="Saving"');
  expect(icon).not.toContain(">Saving<");
  for (const html of [button, icon]) {
    expect(html).toContain("disabled");
    expect(html).toContain('aria-busy="true"');
  }
});

it("flips only the changed digits on a confirmed receipt", () => {
  const score = (previous: number) => render(<FlipNumber tiles previous={previous} value={120} />);
  expect(score(119).match(/data-flip/g)).toHaveLength(2);
  expect(score(118)).not.toContain("data-flip");
  expect(score(120)).not.toContain("data-flip");
});

it("replaces an existing card without letting its cleanup cancel a newer one", () => {
  const first = vi.fn(), second = vi.fn(), third = vi.fn();
  const release = claim(first);
  const next = claim(second);
  release!();
  const last = claim(third);
  expect(first).toHaveBeenCalledOnce();
  expect(second).toHaveBeenCalledOnce();
  expect(third).not.toHaveBeenCalled();
  next!();
  last!();
});

it("blocks a double submit, then allows a retry and a second successful save", async () => {
  const lock = { current: false };
  const action = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(true);
  const first = submitOnce(lock, action);
  await submitOnce(lock, action);
  expect(action).toHaveBeenCalledOnce();
  expect(await first).toBe(false);
  for (let save = 0; save < 2; save++) expect(await submitOnce(lock, action)).toBe(true);
  expect(action).toHaveBeenCalledTimes(3);
});

it("keeps confirmation and validation in place without opening a dialog", () => {
  const html = render(<Confirmation title="Leave?" confirmLabel="Leave" cancelLabel="Cancel"
    disabled onConfirm={vi.fn()} onCancel={vi.fn()} error="Choose someone"><select /></Confirmation>);
  expect(html).not.toContain("<dialog");
  expect(html).toContain('role="alert"');
  expect(html).toMatch(/Cancel.*disabled.*Leave/);
});

it("keeps an unopened sheet and its private content out of the page", () => {
  expect(render(<Sheet open={false} title="Viewer" kind="full" onClose={vi.fn()}>Private</Sheet>)).toBe("");
});

it("does not replace a busy question with another", () => {
  const release = claim(() => false);
  expect(claim(vi.fn())).toBeUndefined();
  release!();
});

it("leaves the card available when an action declines confirmation", async () => {
  const lock = { current: false };
  expect(await submitOnce(lock, () => false)).toBe(false);
  expect(lock.current).toBe(false);
});

it("puts destructive actions last while preserving the caller's order", () => {
  const items = [Trash2, Pencil, UserMinus, X].map(icon => ({ icon, label: String(icon), onSelect: vi.fn() }));
  const rows = menuRows(items);
  expect(rows.map(row => row.icon)).toEqual([Pencil, X, Trash2, UserMinus]);
  expect(rows.map(row => row.danger)).toEqual([false, false, true, true]);
  expect(items[0].icon).toBe(Trash2);
});

it("reserves the same space above confirmation buttons before and after an error", () => {
  for (const error of ["", "Couldn’t delete"]) {
    const html = render(<Confirmation title="Delete?" confirmLabel="Delete" cancelLabel="Cancel"
      onConfirm={vi.fn()} onCancel={vi.fn()} error={error} />);
    expect(html).toContain('data-reserve="true">' + error + '</div>');
  }
});
