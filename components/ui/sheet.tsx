"use client";

import { createContext, useCallback, useContext, useState, type ReactElement, type ReactNode, type RefObject } from "react";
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

export function Sheet(props: Props) {
  const exit = useContext(Exit);
  const { value, closing, key, clear } = useRetained(props.open && !exit ? props : null);
  if (!value) return null;
  return <Overlay {...value} active={!closing} onExited={exit ?? clear}>
    <Exit key={key} value={closing ? exit ?? clear : null}>{value.children}</Exit>
  </Overlay>;
}
