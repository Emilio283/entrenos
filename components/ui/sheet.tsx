"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { Overlay } from "./overlay";

type Props = {
  open: boolean;
  anchor?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  title: string;
  heading?: ReactNode;
  kind: "bottom" | "full" | "panel";
  children: ReactNode;
};

const Exit = createContext<(() => void) | null>(null);

export function useSheetClosing() {
  return !!useContext(Exit);
}

function useRetained<T>(value: T | null) {
  const [last, setLast] = useState({ value, closing: false, key: 0 });
  const clear = useCallback(() => setLast({ value: null, closing: false, key: 0 }), []);
  const visible = value ?? last.value;
  const closing = !value && !!visible;
  const key = last.key + Number(last.closing && !closing);
  if (visible !== last.value || closing !== last.closing) setLast({ value: visible, closing, key });
  return { value: visible, closing, key, clear };
}

export function SheetSlot({ children }: { children: ReactElement | false | null | undefined }) {
  const { value, closing, key, clear } = useRetained(children || null);
  return value && <Exit key={key} value={closing ? clear : null}>{value}</Exit>;
}

const Dismiss = createContext<((close: () => void) => () => void) | null>(null);

export function SheetStep({ title, onClose, children }: Pick<Props, "title" | "onClose" | "children">) {
  const parent = useContext(Dismiss);
  useLayoutEffect(() => parent?.(onClose), [parent, onClose]);
  return parent ? children : <Sheet open kind="bottom" title={title} onClose={onClose}>{children}</Sheet>;
}

export function Sheet(props: Props) {
  const dismiss = useRef<(() => void) | null>(null);
  const register = useCallback((close: () => void) => {
    dismiss.current = close;
    return () => { dismiss.current = null; };
  }, []);
  const exit = useContext(Exit);
  const { value, closing, key, clear } = useRetained(props.open && !exit ? props : null);
  if (!value) return null;
  return <Overlay {...value} onClose={() => (dismiss.current ?? value.onClose)()} active={!closing} onExited={exit ?? clear}>
    <Exit key={key} value={closing ? exit ?? clear : null}><Dismiss value={register}>{value.children}</Dismiss></Exit>
  </Overlay>;
}
