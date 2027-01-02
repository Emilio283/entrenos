"use client";

import { useCallback, useState, type ReactNode, type RefObject } from "react";
import { Overlay } from "./overlay";

type Props = {
  open: boolean;
  anchor?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  title: string;
  kind: "bottom" | "full" | "panel";
  children: ReactNode;
};

export function Sheet(props: Props) {
  const [last, setLast] = useState<Props | null>(props.open ? props : null);
  const clear = useCallback(() => setLast(null), []);
  if (props.open && last !== props) setLast(props);
  const visible = props.open ? props : last;
  if (!visible) return null;
  return <Overlay {...visible} active={props.open} onExited={clear} />;
}
