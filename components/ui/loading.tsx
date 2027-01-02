"use client";

import type { ReactNode } from "react";
import { useText } from "../language";
import s from "./controls.module.css";

export function Loading({ children, icon }: { children?: ReactNode; icon?: boolean }) {
  const { t } = useText();
  return <span className={s.loading} role="status">
    <span className={icon ? "sr-only" : undefined}>{children ?? t.loading}</span>
  </span>;
}
