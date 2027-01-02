export type Mode = "first" | "starting" | "live" | "multiple" | "switching" | "blocked";
export type Facing = "environment" | "user";

const key = "entrenos:camera";

function remembered() {
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}

function remember(allowed: boolean) {
  try {
    if (allowed) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {}
}

function release(stream?: MediaStream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function cameraSession(video: HTMLVideoElement, publish: (mode: Mode) => void, side: { current: Facing }) {
  let stream: MediaStream | undefined;
  let generation = 0;
  let mode: Mode = "first";
  let enabled = side.current === "user";
  let frozen: HTMLCanvasElement | undefined;

  function clearFrame() {
    if (!frozen) return;
    frozen.remove();
    frozen.width = 0;
    frozen = undefined;
  }

  function freeze() {
    if (!video.videoWidth || typeof matchMedia === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    try {
      context.drawImage(video, 0, 0);
    } catch {
      return;
    }
    canvas.style.transform = video.style.transform;
    canvas.onanimationend = canvas.onanimationcancel = () => {
      if (frozen === canvas) clearFrame();
    };
    frozen = canvas;
    video.after(canvas);
  }

  function show(next: Mode) {
    mode = next;
    publish(next);
  }

  function detach() {
    release(stream);
    stream = undefined;
    video.style.opacity = "0";
    video.srcObject = null;
  }

  function stop(switching = false) {
    generation++;
    clearFrame();
    if (switching) freeze();
    detach();
  }

  async function start(action: "resume" | "enable" | "switch" = "resume") {
    const switching = action === "switch";
    enabled ||= action === "enable";
    stop(switching);
    const current = generation;
    const devices = navigator.mediaDevices;
    if (!devices?.getUserMedia) {
      clearFrame();
      return show("blocked");
    }
    if (!enabled && !remembered()) {
      const permission = await navigator.permissions?.query({ name: "camera" }).catch(() => undefined);
      if (current !== generation) return;
      if (permission?.state !== "granted") return show(permission?.state === "denied" ? "blocked" : "first");
    }
    show(switching ? "switching" : "starting");
    const facing = side.current;
    const attempts = [facing];
    if (switching) attempts.unshift(facing === "environment" ? "user" : "environment");
    else if (facing === "user") attempts.push("environment");
    for (const requested of attempts) {
      try {
        const next = await devices.getUserMedia({
          video: { facingMode: requested, width: { ideal: 1600 }, height: { ideal: 1600 } },
        });
        if (current !== generation) return release(next);
        stream = next;
        next.getVideoTracks().forEach(track => track.addEventListener?.("ended", () => {
          if (current === generation) void start();
        }));
        video.srcObject = next;
        await video.play();
        if (current !== generation) return;
        const actual = next.getVideoTracks()[0]?.getSettings?.().facingMode;
        side.current = actual === "user" || actual === "environment" ? actual : requested;
        video.style.transform = side.current === "user" ? "scaleX(-1)" : "";
        video.style.opacity = "";
        enabled = true;
        remember(true);
        if (switching) {
          if (frozen) frozen.dataset.fading = "";
          return show("multiple");
        }
        show("live");
      } catch {
        if (current !== generation) return;
        detach();
        continue;
      }
      try {
        const inputs = await devices.enumerateDevices();
        if (current === generation && inputs.filter(d => d.kind === "videoinput").length > 1) show("multiple");
      } catch {}
      return;
    }
    clearFrame();
    remember(false);
    show(enabled ? "blocked" : "first");
  }

  return {
    start, stop,
    live: () => !!stream && (mode === "live" || mode === "multiple"),
    switchCamera: () => {
      if (stream && mode === "multiple") return start("switch");
    },
  };
}
