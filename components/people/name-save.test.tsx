import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { useNameSave } from "./name-save";

vi.mock("../ui/track-back", () => ({
  useOverlayBack: vi.fn(),
  afterBack: async (run: () => void) => run(),
}));
vi.mock("../ui/use-refresh", () => ({ useRefresh: () => vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

function edit(value = "Ana") {
  const save = vi.fn<(data: { name: string }) => Promise<boolean>>().mockResolvedValue(true);
  const back = vi.fn();
  let name!: ReturnType<typeof useNameSave>;
  function Visit() {
    name = useNameSave(save, back);
    return null;
  }
  renderToStaticMarkup(<Visit />);
  const input = { value, defaultValue: "Alex", readOnly: false };
  name.input.current = input as HTMLInputElement;
  return { name, input, save, back };
}

it("joins WebKit blur without a related target and Back, and waits for one write", async () => {
  const { name, back, save } = edit();
  let finish!: (ok: boolean) => void;
  save.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const blur = name.commit();
  const exit = name.commit(back);
  expect(back).not.toHaveBeenCalled();
  expect(save).toHaveBeenCalledExactlyOnceWith({ name: "Ana" });
  finish(true);
  await Promise.all([blur, exit]);
  expect(back).toHaveBeenCalledOnce();
});

it("a second press cannot open History behind the first pending exit", async () => {
  const { name, save, back } = edit();
  const history = vi.fn();
  await Promise.all([name.commit(back), name.commit(history)]);
  expect(save).toHaveBeenCalledOnce();
  expect(back).toHaveBeenCalledOnce();
  expect(history).not.toHaveBeenCalled();
});

it("keeps failed input for a retry and never leaves on failure", async () => {
  const { name, save, back, input } = edit();
  save.mockResolvedValueOnce(false);
  await name.commit(back);
  expect(input.value).toBe("Ana");
  expect(input.readOnly).toBe(false);
  expect(back).not.toHaveBeenCalled();
  await name.commit(back);
  expect(back).toHaveBeenCalledOnce();
});

it.each(["", "  ", "Alex"])("keeps the saved name and exits without writing %j", async value => {
  const { name, input, save, back } = edit(value);
  await name.commit(back);
  expect(save).not.toHaveBeenCalled();
  expect(input.value).toBe("Alex");
  expect(back).toHaveBeenCalledOnce();
});

it("does not repeat a completed blur save before the refreshed name arrives", async () => {
  const { name, back, save, input } = edit();
  await name.commit();
  expect(input.defaultValue).toBe("Alex");
  await name.commit(back);
  expect(save).toHaveBeenCalledOnce();
  expect(back).toHaveBeenCalledOnce();
});
