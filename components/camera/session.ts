export type Mode = "first" | "starting" | "live" | "multiple" | "switching" | "blocked";
type Facing = "environment" | "user";

function release(stream?: MediaStream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function cameraSession(video: HTMLVideoElement, publish: (mode: Mode) => void) {
  let facing: Facing = "environment";
  let stream: MediaStream | undefined;
  let generation = 0;
  let mode: Mode = "first";
  let enabled = false;

  function show(next: Mode) {
    mode = next;
    publish(next);
  }

  function detach() {
    release(stream);
    stream = undefined;
    video.hidden = true;
    video.srcObject = null;
  }

  function stop() {
    generation++;
    detach();
  }

  async function start(action: "resume" | "enable" | "switch" = "resume") {
    const switching = action === "switch";
    enabled ||= action === "enable";
    stop();
    const current = generation;
    const devices = navigator.mediaDevices;
    if (!devices?.getUserMedia) return show("blocked");
    if (!enabled) {
      const permission = await navigator.permissions?.query({ name: "camera" }).catch(() => undefined);
      if (current !== generation) return;
      if (permission?.state !== "granted") return show(permission?.state === "denied" ? "blocked" : "first");
    }
    show(switching ? "switching" : "starting");
    const attempts = [facing];
    if (switching) attempts.unshift(facing === "environment" ? "user" : "environment");
    for (const requested of attempts) {
      try {
        const next = await devices.getUserMedia({
          video: { facingMode: requested, width: { ideal: 1600 }, height: { ideal: 1600 } },
        });
        if (current !== generation) return release(next);
        stream = next;
        video.srcObject = next;
        await video.play();
        if (current !== generation) return;
        const actual = next.getVideoTracks()[0]?.getSettings?.().facingMode;
        facing = actual === "user" || actual === "environment" ? actual : requested;
        video.style.transform = facing === "user" ? "scaleX(-1)" : "";
        video.hidden = false;
        enabled = true;
        if (switching) return show("multiple");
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
    show("blocked");
  }

  return {
    start, stop,
    live: () => !!stream && (mode === "live" || mode === "multiple"),
    switchCamera: () => {
      if (stream && mode === "multiple") return start("switch");
    },
  };
}
