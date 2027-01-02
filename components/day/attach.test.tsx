import { Children, isValidElement, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { shrink } from "@/lib/client/image";
import type { Post } from "@/lib/domain/posts";
import { Attach } from "./attach";

const hooks = vi.hoisted(() => ({ index: 0, values: [] as unknown[] }));
vi.mock("react", async original => {
  const slot = (initial: unknown) => {
    const i = hooks.index++;
    if (!(i in hooks.values)) hooks.values[i] = initial;
    return i;
  };
  return {
    ...await original<typeof import("react")>(),
    useEffect() {},
    useRef: (initial: unknown) => hooks.values[slot({ current: initial })],
    useState(initial: unknown) {
      const i = slot(initial);
      return [hooks.values[i], (next: unknown) => { hooks.values[i] = next; }];
    },
  };
});
vi.mock("@/components/group/context", () => ({ useGroup: () => ({ id: "g", me: { id: "me" } }) }));
vi.mock("@/components/language", async () => {
  const { text } = await import("@/lib/text");
  return { useText: () => ({ t: text.en }) };
});
vi.mock("@/components/log/photo", () => ({ useFailure: () => () => "failed" }));
vi.mock("@/components/ui/use-refresh", () => ({ useRefresh: () => vi.fn() }));
vi.mock("@/lib/client/image", () => ({ shrink: vi.fn() }));

type Props = { children?: ReactNode; type?: string; onClick?: () => Promise<void>; onChange?: (event: unknown) => void };

function find(match: (props: Props) => boolean) {
  hooks.index = 0;
  let found: Props | undefined;
  (function walk(node: ReactNode) {
    Children.forEach(node, child => {
      if (!isValidElement<Props>(child)) return;
      if (match(child.props)) found = child.props;
      walk(child.props.children);
    });
  })(Attach({ post: { id: "w", notes: [], photos: [] } as unknown as Post }));
  return found!;
}

test("a retry sends the same photo bytes, and another photo is prepared anew", async () => {
  let made = 0;
  vi.mocked(shrink).mockImplementation(async () => new File(["version " + ++made], "photo.jpg"));
  const fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", fetch);
  const choose = () => find(p => p.type === "file").onChange!({ target: { files: [new File(["x"], "x.jpg")], value: "" } });
  const save = () => find(p => p.children === "Save").onClick!();
  try {
    choose();
    await save();
    await save();
    choose();
    await save();
    const sent = await Promise.all(fetch.mock.calls.map(([, { body }]) => (body.get("photo") as File).text()));
    expect(sent).toEqual(["version 1", "version 1", "version 2"]);
  } finally { vi.unstubAllGlobals(); }
});
