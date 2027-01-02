import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from "react";
import { CameraOff, Image, SwitchCamera } from "lucide-react";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import { drawFrame } from "./crop";
import { cameraSession, type Facing, type Mode } from "./session";
import s from "./screen.module.css";

export function Lens({ side, onPhoto, busy, children }: {
  side: { current: Facing };
  onPhoto: (file: () => Promise<Blob | null>, origin?: DOMRect) => void;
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
    const camera = cameraSession(video.current!, setMode, side);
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
  }, [side]);

  function shoot() {
    if (mode === "first") return void session.current?.start("enable");
    if (mode === "blocked") return native.current?.click();
    const source = video.current!;
    if (!session.current?.live() || !source.videoWidth) return;
    const origin = source.getBoundingClientRect();
    onPhoto(async () => {
      const canvas = document.createElement("canvas");
      drawFrame(source, canvas);
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/jpeg", 0.95);
      });
    }, origin);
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
      <div className={s.corners}>
        {children}
        <button data-press="" className={s.none} disabled={busy} onClick={() => onPhoto(async () => null)}>
          <CameraOff size={18} strokeWidth={1.75} aria-hidden/>
          {c.none}
        </button>
      </div>
    </div>
    <div className={s.controls}>
      <CameraControls mode={mode} busy={busy} shoot={shoot}
        switchCamera={() => session.current?.switchCamera()} upload={() => upload.current?.click()}/>
      <input hidden ref={native} type="file" accept="image/*" capture="environment" onChange={select}/>
      <input hidden ref={upload} type="file" accept="image/*" onChange={select}/>
    </div>
  </>;
}

export function CameraControls({ mode, busy, shoot, switchCamera, upload }: {
  mode: Mode;
  busy: boolean;
  shoot: () => void;
  switchCamera: () => void;
  upload: () => void;
}) {
  const { t: { camera: c } } = useText();
  const switching = mode === "switching";
  const [turns, turn] = useState(0);
  return <>
    <IconButton className={s.round} label={c.choose} icon={Image} disabled={busy} onClick={upload}/>
    <button data-press="shutter" className={s.shutter} disabled={busy || mode === "starting"} aria-disabled={switching} aria-label={c.shoot} onClick={shoot}/>
    {(mode === "multiple" || switching) && <IconButton className={s.round} label={c.switchCamera} icon={SwitchCamera}
      style={{ "--rotation": turns * 180 + "deg" } as CSSProperties}
      disabled={busy} aria-disabled={switching} onClick={switching ? undefined : () => {
        turn(value => value + 1);
        switchCamera();
      }}/>}
  </>;
}
