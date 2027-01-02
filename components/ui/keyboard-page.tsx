"use client";

import { useRef, type ComponentProps } from "react";
import { useKeyboard } from "./use-keyboard";
import styles from "./keyboard-page.module.css";

export function KeyboardPage({ className, ...props }: ComponentProps<"main">) {
  const page = useRef<HTMLElement>(null);
  useKeyboard(page);
  return <main {...props} ref={page} className={styles.page + " " + className} />;
}
