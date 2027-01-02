import { Feedback } from "@/components/ui/feedback";
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useText } from "@/components/language";
import { reducedMotion } from "@/components/ui/motion";
import { dragOffset, gesture, insideEdges, play } from "./movement";
import styles from "./viewer.module.css";

type Props = {
  children: ReactNode;
  move?: (step: number) => boolean;
  close: () => void;
};

export function typing(element: Element | null) {
  return element instanceof HTMLElement && (element.isContentEditable || element.matches("input, textarea, select"));
}

export function Stage({ children, move, close }: Props) {
  const { t } = useText();
  const start = useRef<{ x: number; y: number; time: number; id: number } | null>(null);
  const skip = useRef(false);

  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return;
    skip.current = false;
    if (typing(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
      skip.current = true;
      e.preventDefault();
      return;
    }
    if (!insideEdges(e.clientX, window.innerWidth) || e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, time: e.timeStamp, id: e.pointerId };
  }

  function drag(e: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || origin.id !== e.pointerId) return;
    const offset = dragOffset(e.clientX - origin.x, e.clientY - origin.y);
    if (!offset && !skip.current) return;
    const node = e.currentTarget;
    if (!skip.current) {
      node.setPointerCapture(e.pointerId);
      node.getAnimations?.().forEach(animation => animation.cancel());
      skip.current = true;
    }
    if (!reducedMotion()) node.style.transform = offset ?? "";
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || origin.id !== e.pointerId) return;
    start.current = null;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (dragOffset(dx, dy)) skip.current = true;
    const action = e.type === "pointerup" ? gesture(dx, dy, e.timeStamp - origin.time) : 0;
    if (action === "close") return close();
    const node = e.currentTarget;
    const transform = node.style.transform;
    node.style.transform = "";
    if (action && move?.(action)) return;
    if (transform) play(node, [{ transform }, { transform: "none" }], "adjust");
  }

  return (
    <div className={styles.stage} onPointerDown={down} onPointerMove={drag}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={e => { if (e.target === e.currentTarget) end(e); }}
      onClickCapture={e => {
        if (skip.current && e.detail) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}>
      {children}
      {move && <>
        <button type="button" className={styles.prev} onClick={() => move(-1)}>{t.post.previous}</button>
        <button type="button" className={styles.next} onClick={() => move(1)}>{t.post.next}</button>
      </>}
    </div>
  );
}

export function Picture({ source, alt, onReady }: { source: Blob; alt: string; onReady?: () => void }) {
  const ref = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  const { t } = useText();

  useLayoutEffect(() => {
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
        alt={alt} onLoad={e => {
          play(e.currentTarget, [{ opacity: .25, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], "adjust");
          onReady?.();
        }} onError={() => { setFailed(true); onReady?.(); }} />
    </picture>
  );
}
