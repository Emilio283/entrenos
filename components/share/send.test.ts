import { formatMessage } from "@/lib/domain/share";
import { persist } from "./draft";
import { afterEach, expect, it, vi } from "vitest";
import { canAttach, send } from "./send";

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
  expect(canAttach("a & b", file)).toBe(false);
  await send("a & b", file);
  await send("a & b");
  expect(open).toHaveBeenCalledTimes(2);
  expect(open).toHaveBeenCalledWith("https://wa.me/?text=a%20%26%20b", "_blank", "noopener,noreferrer");
});

it("keeps 250 graphemes and line breaks through the WhatsApp URL", async () => {
  const open = vi.fn();
  vi.stubGlobal("window", { open });
  const line = "👩🏽‍🚀".repeat(248)+"\n&";
  await send(formatMessage({ sentence: "Hi", list: "" }, "link", { line }));
  expect(new URL(open.mock.calls[0][0]).searchParams.get("text")).toBe("Hi\n"+line+"\nlink");
});

it("reports a failed pinned-line flush even after the sheet closes", async () => {
  const failed = vi.fn();
  const fetch = vi.fn().mockResolvedValue({ ok: false });
  vi.stubGlobal("fetch", fetch);
  await persist("g", "w", { line: "Pinned" }, failed);
  expect(failed).toHaveBeenCalledOnce();
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ line: "Pinned" });
});
