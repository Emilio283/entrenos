import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { cameraSession, type Facing, type Mode } from "./session";
import { LanguageProvider } from "@/components/language";
import { Lens, CameraControls } from "./lens";

function stream(facingMode?: string) {
  const stop = vi.fn();
  const track = { stop, getSettings: () => ({ facingMode }) };
  return { stop, getTracks: () => [track], getVideoTracks: () => [track] };
}

function setup(side: { current: Facing } = { current: "environment" }) {
  const getUserMedia = vi.fn<(options: MediaStreamConstraints) => Promise<ReturnType<typeof stream>>>(async () => stream());
  const enumerateDevices = vi.fn(async () => [{ kind: "videoinput" }, { kind: "videoinput" }]);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia, enumerateDevices } });
  const video = { videoWidth: 1280, videoHeight: 720, after: vi.fn(), srcObject: null, style: { transform: "" }, play: vi.fn(async () => {}) };
  const modes: Mode[] = [];
  const camera = cameraSession(video as unknown as HTMLVideoElement, mode => modes.push(mode), side);
  return { camera, video, getUserMedia, enumerateDevices, mode: () => modes.at(-1),
    requests: () => getUserMedia.mock.calls.map(([args]) => (args.video as MediaTrackConstraints).facingMode) };
}

afterEach(() => vi.unstubAllGlobals());

test.each(["single", "failure"])("keeps a working preview without a switch on %s", async reason => {
  const { camera, video, enumerateDevices, mode } = setup();
  if (reason === "failure") enumerateDevices.mockRejectedValueOnce(new Error());
  else enumerateDevices.mockResolvedValueOnce([{ kind: "videoinput" }, { kind: "audioinput" }]);
  await camera.start("enable");
  expect(mode()).toBe("live");
  expect(video.srcObject).toBeTruthy();
  expect(enumerateDevices.mock.invocationCallOrder[0]).toBeGreaterThan(video.play.mock.invocationCallOrder[0]);
});

test("releases before switching, ignores another press and remembers the front camera on return", async () => {
  const { camera, video, getUserMedia, requests, mode } = setup();
  const rear = stream();
  getUserMedia.mockResolvedValueOnce(rear);
  await camera.start("enable");
  expect(mode()).toBe("multiple");
  const switching = camera.switchCamera();
  expect(mode()).toBe("switching");
  expect(camera.live()).toBe(false);
  expect(rear.stop.mock.invocationCallOrder[0]).toBeLessThan(getUserMedia.mock.invocationCallOrder[1]);
  void camera.switchCamera();
  await switching;
  expect(video.style.transform).toBe("scaleX(-1)");
  camera.stop();
  await camera.start();
  await camera.switchCamera();
  expect(requests()).toEqual(["environment", "user", "user", "environment"]);
  expect(video.style.transform).toBe("");
});

test.each([true, false])("tries the previous camera only once after failure, recovery %s", async recovered => {
  const { camera, getUserMedia, requests, mode } = setup();
  await camera.start("enable");
  getUserMedia.mockRejectedValueOnce(new Error());
  if (!recovered) getUserMedia.mockRejectedValueOnce(new Error());
  await camera.switchCamera();
  expect(requests()).toEqual(["environment", "user", "environment"]);
  expect(mode()).toBe(recovered ? "multiple" : "blocked");
});

test("stops a late stream after leaving and never retries a stale request", async () => {
  const { camera, video, getUserMedia } = setup();
  await camera.start("enable");
  const late = stream();
  getUserMedia.mockResolvedValueOnce(late);
  const switching = camera.switchCamera();
  camera.stop();
  await switching;
  expect(late.stop).toHaveBeenCalledOnce();
  expect(video.srcObject).toBeNull();
  expect(getUserMedia).toHaveBeenCalledTimes(2);
});

test("leaving during playback releases the attached stream and cancels fallback", async () => {
  const { camera, video, getUserMedia } = setup();
  await camera.start("enable");
  const front = stream("user");
  getUserMedia.mockResolvedValueOnce(front);
  video.play.mockImplementationOnce(async () => {
    camera.stop();
    throw new Error("interrupted");
  });
  await camera.switchCamera();
  expect(front.stop).toHaveBeenCalledOnce();
  expect(video.srcObject).toBeNull();
  expect(camera.live()).toBe(false);
  expect(getUserMedia).toHaveBeenCalledTimes(2);
});

test("an old count cannot enable switching for a new session", async () => {
  const { camera, enumerateDevices, mode } = setup();
  const count = Promise.withResolvers<{ kind: string }[]>();
  enumerateDevices.mockReturnValueOnce(count.promise).mockResolvedValueOnce([{ kind: "videoinput" }]);
  const first = camera.start("enable");
  await vi.waitFor(() => expect(enumerateDevices).toHaveBeenCalledOnce());
  camera.stop();
  await camera.start();
  count.resolve([{ kind: "videoinput" }, { kind: "videoinput" }]);
  await first;
  expect(mode()).toBe("live");
});

test("uses the actual facing direction and changes the mirror only with the playing picture", async () => {
  const { camera, video, getUserMedia, requests } = setup();
  getUserMedia.mockResolvedValueOnce(stream("user"));
  await camera.start("enable");
  expect(video.style.transform).toBe("scaleX(-1)");
  video.play.mockImplementationOnce(async () => {
    expect(video.style.transform).toBe("scaleX(-1)");
    expect(camera.live()).toBe(false);
  });
  await camera.switchCamera();
  expect(requests()).toEqual(["environment", "environment"]);
  expect(video.style.transform).toBe("");
});

test("only multiple live inputs show the switch, which stays focusable and undimmed while switching", () => {
  const controls = (mode: Mode) => renderToStaticMarkup(<CameraControls mode={mode} busy={false}
    shoot={vi.fn()} switchCamera={vi.fn()} upload={vi.fn()}/>);
  for (const mode of ["first", "starting", "live", "blocked"] as const) expect(controls(mode)).not.toContain("Switch camera");
  expect(controls("multiple")).toContain("Switch camera");
  const buttons = controls("switching").match(/<button[^>]*>/g)!;
  const toggle = buttons.find(button => button.includes("Switch camera"));
  expect(toggle).toContain('aria-disabled="true"');
  expect(toggle).not.toContain(" disabled");
  const shutter = buttons.find(button => button.includes("Take photo"));
  expect(shutter).toContain('aria-disabled="true"');
  expect(shutter).not.toContain(" disabled");
});

function preview(reduced = false) {
  const drawImage = vi.fn();
  const canvas = { width: 0, height: 0, style: { transform: "" }, dataset: {} as Record<string, string>,
    getContext: () => ({ drawImage }), remove: vi.fn(), onanimationend: vi.fn() };
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  vi.stubGlobal("document", { createElement: () => canvas });
  return { ...setup(), canvas, drawImage };
}

test("freezes the old mirror before stopping, then discards the frame after the new camera plays", async () => {
  const { camera, video, getUserMedia, canvas, drawImage } = preview();
  const front = stream("user");
  getUserMedia.mockResolvedValueOnce(front);
  await camera.start("enable");
  const switching = camera.switchCamera();
  expect(drawImage).toHaveBeenCalledWith(video, 0, 0);
  expect(drawImage.mock.invocationCallOrder[0]).toBeLessThan(front.stop.mock.invocationCallOrder[0]);
  expect(canvas.style.transform).toBe("scaleX(-1)");
  expect(canvas.dataset.fading).toBeUndefined();
  await switching;
  expect(video.style.transform).toBe("");
  expect(canvas.dataset.fading).toBeDefined();
  canvas.onanimationend();
  expect(canvas.remove).toHaveBeenCalledOnce();
  expect(canvas.width).toBe(0);
});

test("skips the frozen picture with reduced motion", async () => {
  const { camera, drawImage, video } = preview(true);
  await camera.start("enable");
  await camera.switchCamera();
  expect(drawImage).not.toHaveBeenCalled();
  expect(video.style.transform).toBe("scaleX(-1)");
});

test("leaving during a switch erases the frozen frame immediately", async () => {
  const { camera, canvas } = preview();
  await camera.start("enable");
  const switching = camera.switchCamera();
  camera.stop();
  await switching;
  expect(canvas.width).toBe(0);
  expect(canvas.remove).toHaveBeenCalledOnce();
});

test("places the image picker before the shutter and keeps the floating controls disabled during capture", () => {
  const html = renderToStaticMarkup(<Lens side={{ current: "environment" }} busy onPhoto={vi.fn()}><span>News</span></Lens>);
  expect(html).toMatch(/News.*disabled=""[^>]*>.*No photo.*Choose a photo.*Take photo/);
  expect(html).not.toContain("Enable camera");
  expect(html.match(/disabled=""/g)).toHaveLength(3);
});

test.each(["es", "en"] as const)("orders the three controls with translated icon labels in %s", language => {
  const html = renderToStaticMarkup(<LanguageProvider language={language} theme={null}>
    <CameraControls mode="multiple" busy={false} upload={vi.fn()} switchCamera={vi.fn()} shoot={vi.fn()}/>
  </LanguageProvider>);
  expect(Array.from(html.matchAll(/aria-label="([^"]+)"/g), match => match[1])).toEqual(language === "es"
    ? ["Elegir una foto", "Sacar foto", "Cambiar cámara"]
    : ["Choose a photo", "Take photo", "Switch camera"]);
});

test("a new lens in the same visit starts with the last working camera, a fresh visit starts on the back", async () => {
  const side = { current: "environment" as Facing };
  const first = setup(side);
  await first.camera.start("enable");
  await first.camera.switchCamera();
  first.camera.stop();
  const returned = setup(side);
  await returned.camera.start();
  expect(returned.requests()).toEqual(["user"]);
  expect(returned.video.style.transform).toBe("scaleX(-1)");
  returned.camera.stop();
  const fresh = setup();
  await fresh.camera.start("enable");
  expect(fresh.requests()).toEqual(["environment"]);
});

test.each([true, false])("a remembered front camera falls back once, recovery %s", async recovered => {
  const side = { current: "user" as Facing };
  const { camera, getUserMedia, requests, mode, video } = setup(side);
  getUserMedia.mockRejectedValueOnce(new Error());
  if (!recovered) getUserMedia.mockRejectedValueOnce(new Error());
  await camera.start();
  expect(requests()).toEqual(["user", "environment"]);
  expect(mode()).toBe(recovered ? "multiple" : "blocked");
  expect(side.current).toBe(recovered ? "environment" : "user");
  expect(video.style.transform).toBe("");
});
