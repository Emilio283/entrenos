import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { CameraOff, Image, SwitchCamera } from "lucide-react";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import { drawFrame } from "./crop";
import { cameraSession, type Mode } from "./session";
import s from "./screen.module.css";

export function Lens({ onPhoto, busy, children }: {
  onPhoto: (file: () => Promise<Blob | null>) => void;
  busy: boolean;
  children: ReactNode;
}) {
  const { t: { camera: c } } = useText();
  const video = useRef<HTMLVideoElement>(null);
  const native = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>("first");
  const session = useRef<ReturnType<typeof cameraSession> | null>(null);

  useEffect(() => {
    const camera = cameraSession(video.current!, setMode);
    session.current = camera;
    function visibility() {
      if (document.hidden) camera.stop();
      else void camera.start();
    }
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      camera.stop();
      session.current = null;
    };
  }, []);

  function shoot() {
    if (mode === "first") return void session.current?.start("enable");
    if (mode === "blocked") return native.current?.click();
    const source = video.current!;
    if (!session.current?.live() || !source.videoWidth) return;
    onPhoto(async () => {
      const canvas = document.createElement("canvas");
      drawFrame(source, canvas);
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
      <CameraControls mode={mode} busy={busy} shoot={shoot}
        switchCamera={() => session.current?.switchCamera()} upload={() => upload.current?.click()}
        none={() => onPhoto(async () => null)}/>
      <input hidden ref={native} type="file" accept="image/*" capture="environment" onChange={select}/>
      <input hidden ref={upload} type="file" accept="image/*" onChange={select}/>
    </div>
  </>;
}

export function CameraControls({ mode, busy, shoot, switchCamera, upload, none }: {
  mode: Mode;
  busy: boolean;
  shoot: () => void;
  switchCamera: () => void;
  upload: () => void;
  none: () => void;
}) {
  const { t: { camera: c } } = useText();
  const switching = mode === "switching";
  return <>
    <button className={s.shutter} disabled={busy || switching || mode === "starting"} aria-label={c.shoot} onClick={shoot}/>
    <div>
      <span>
        <IconButton label={c.upload} icon={Image} disabled={busy} onClick={upload}/>
        {(mode === "multiple" || switching) && <IconButton label={c.switchCamera} icon={SwitchCamera}
          aria-disabled={busy || switching} onClick={busy || switching ? undefined : switchCamera}/>}
      </span>
      <button className={s.none} disabled={busy} onClick={none}>
        <CameraOff size={22} strokeWidth={1.75} color="var(--secondary-text)" aria-hidden/>
        {c.none}
      </button>
    </div>
  </>;
}
