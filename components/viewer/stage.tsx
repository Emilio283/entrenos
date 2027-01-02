import { Feedback } from "@/components/ui/feedback";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useText } from "@/components/language";
import { dismiss } from "./story";
import styles from "./viewer.module.css";

type Props = {
  children: ReactNode;
  move: (step: number) => void;
  close: () => void;
};

export function typing(element: Element | null) {
  return element instanceof HTMLElement && (element.isContentEditable || element.matches("input, textarea, select"));
}

export function Stage({ children, move, close }: Props) {
  const { t } = useText();
  const start = useRef<{ x: number; y: number; time: number; id: number } | null>(null);
  const skip = useRef(false);
  const [offset, setOffset] = useState(0);

  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return;
    skip.current = false;
    if (typing(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
      skip.current = true;
      e.preventDefault();
      return;
    }
    if (e.clientX < 24 || e.clientX > window.innerWidth - 24 || e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, time: e.timeStamp, id: e.pointerId };
  }

  function drag(e: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || origin.id !== e.pointerId) return;
    const dy = e.clientY - origin.y;
    const dx = Math.abs(e.clientX - origin.x);
    if (Math.max(dx, Math.abs(dy)) < 8 && !skip.current) return;
    skip.current = true;
    if (!offset && dx > Math.abs(dy)) {
      start.current = null;
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setOffset(Math.max(0, dy));
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || origin.id !== e.pointerId) return;
    start.current = null;
    setOffset(0);
    if (e.type === "pointerup" && dismiss(e.clientX - origin.x, e.clientY - origin.y, e.timeStamp - origin.time)) close();
  }

  return (
    <div className={styles.stage} onPointerDown={down} onPointerMove={drag}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={e => { if (e.target === e.currentTarget) end(e); }}
      style={offset ? { transform: `translateY(${offset}px) scale(${1 - Math.min(offset / 2000, 0.08)})`, transition: "none" } : undefined}
      onClickCapture={e => {
        if (skip.current && e.detail) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}>
      {children}
      <button type="button" className={styles.prev} onClick={() => move(-1)}>{t.post.previous}</button>
      <button type="button" className={styles.next} onClick={() => move(1)}>{t.post.next}</button>
    </div>
  );
}

export function Picture({ source, alt, onReady }: { source: Blob; alt: string; onReady?: () => void }) {
  const ref = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  const { t } = useText();

  useEffect(() => {
    const image = ref.current;
    if (!image) return;
    const url = URL.createObjectURL(source);
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [source]);

  if (failed) return <Feedback>{t.post.failed}</Feedback>;
  return (
    <picture>
      <img ref={ref} draggable={false}
        alt={alt} onLoad={onReady} onError={() => { setFailed(true); onReady?.(); }} />
    </picture>
  );
}
