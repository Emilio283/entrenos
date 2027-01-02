"use client";

import type { ReactNode } from "react";
import { useText } from "../language";
import { Logo } from "../logo";
import s from "./loading.module.css";

export function Loading({ children, size = 20, overlay, button }: {
  children?: ReactNode;
  size?: number;
  overlay?: boolean;
  button?: "icon" | "label";
}) {
  const { t } = useText();
  const mark = <span className={s.hinge} aria-hidden="true" style={{ width: size, height: size }}>
    <Logo size={size} />
    <i className={s.top}><Logo size={size} /></i>
    <i className={s.bottom}><Logo size={size} /></i>
  </span>;
  if (button) return <span className={s.action} data-button={button} aria-hidden={button === "icon"}>
    {mark}<span>{children}</span>
  </span>;
  return <span className={s.loading} role="status" data-overlay={overlay} data-page={size === 52}>
    {mark}<span className={overlay ? "sr-only" : undefined}>{children ?? t.loading}</span>
  </span>;
}
