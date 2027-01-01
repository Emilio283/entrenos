import { afterEach, expect, it, vi } from "vitest";
import { send } from "./send";

afterEach(() => vi.unstubAllGlobals());

it("shares the file and text together or opens WhatsApp directly", async () => {
  const open = vi.fn();
  const share = vi.fn();
  const file = new File(["photo"], "photo.jpg");
  const canShare = vi.fn().mockReturnValue(true);
  vi.stubGlobal("window", { open });
  vi.stubGlobal("navigator", { share, canShare });
  await send("a & b", file);
  expect(share).toHaveBeenCalledWith({ text: "a & b", files: [file] });
  expect(open).not.toHaveBeenCalled();
  canShare.mockReturnValue(false);
  await send("a & b", file);
  await send("a & b");
  expect(open).toHaveBeenCalledTimes(2);
  expect(open).toHaveBeenCalledWith("https://wa.me/?text=a%20%26%20b", "_blank", "noopener,noreferrer");
});
