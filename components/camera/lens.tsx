import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { CameraOff, Image } from "lucide-react";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import { crop } from "./crop";
import s from "./screen.module.css";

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

export function Lens({ onPhoto, busy, children }: {
  onPhoto: (file: () => Promise<Blob | null>) => void;
  busy: boolean;
  children: ReactNode;
}) {
  const { t: { camera: c } } = useText();
  const video = useRef<HTMLVideoElement>(null);
  const native = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"first" | "starting" | "live" | "blocked">("first");
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const element = video.current!;
    let active = true;
    let stream: MediaStream | undefined;
    let generation = 0;
    function stop() {
      generation++;
      stream?.getTracks().forEach(track => track.stop());
      element.srcObject = null;
    }
    async function start() {
      stop();
      if (document.hidden) return;
      const current = generation;
      try {
        if (!navigator.mediaDevices?.getUserMedia) return setMode("blocked");
        if (!enabled && !remembered()) {
          const permission = await navigator.permissions.query({ name: "camera" });
          if (!active || generation !== current) return;
          if (permission.state !== "granted") {
            setMode(permission.state === "denied" ? "blocked" : "first");
            return;
          }
        }
        setMode("starting");
        const source = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1600 }, height: { ideal: 1600 } },
        });
        if (generation !== current) return source.getTracks().forEach(track => track.stop());
        stream = source;
        source.getVideoTracks().forEach(track => track.addEventListener("ended", () => {
          if (generation === current) void start();
        }));
        element.srcObject = source;
        await element.play();
        if (generation !== current) return;
        remember(true);
        setMode("live");
      } catch {
        if (generation !== current) return;
        stop();
        remember(false);
        setMode(enabled ? "blocked" : "first");
      }
    }
    void start();
    document.addEventListener("visibilitychange", start);
    return () => {
      active = false;
      stop();
      document.removeEventListener("visibilitychange", start);
    };
  }, [enabled]);

  function shoot() {
    if (mode === "first") return setEnabled(true);
    const source = video.current!;
    if (mode !== "live" || !source.videoWidth) return native.current?.click();
    onPhoto(async () => {
      const canvas = document.createElement("canvas");
      const { width, height } = source.getBoundingClientRect();
      const context = canvas.getContext("2d");
      if (!width || !height || !context) throw new Error();
      const frame = crop(source.videoWidth, source.videoHeight, width, height);
      canvas.width = Math.round(frame[2]);
      canvas.height = Math.round(frame[3]);
      context.drawImage(source, ...frame, 0, 0, canvas.width, canvas.height);
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/jpeg", 0.95);
      });
    });
  }

  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onPhoto(async () => file);
  }

  return <>
    <div className={s.lens}>
      <div className={s.scene}><video ref={video} muted playsInline aria-hidden /></div>
      <div className={s.frame}><i/><i/><i/><i/></div>
      {mode === "first" && !busy && <Button className={s.enable} kind="quiet" onClick={shoot}>{c.enable}</Button>}
      {mode === "blocked" && <p>{c.blocked}</p>}
    </div>
    <div className={s.controls}>
      {children}
      <button className={s.shutter} disabled={busy || mode === "starting"} aria-label={c.shoot} onClick={shoot}/>
      <div>
        <IconButton label={c.upload} icon={Image} disabled={busy} onClick={() => upload.current?.click()}/>
        <button className={s.none} disabled={busy} onClick={() => onPhoto(async () => null)}>
          <CameraOff size={22} strokeWidth={1.75} color="var(--secondary-text)" aria-hidden/>
          {c.none}
        </button>
      </div>
      <input hidden ref={native} type="file" accept="image/*" capture="environment" onChange={select}/>
      <input hidden ref={upload} type="file" accept="image/*" onChange={select}/>
    </div>
  </>;
}
