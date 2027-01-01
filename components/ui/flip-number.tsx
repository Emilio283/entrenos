"use client";

import { useText } from "@/components/language";
import styles from "./controls.module.css";

export function FlipNumber({ value }: { value: number }) {
  const { locale } = useText();
  return (
    <strong aria-live="polite">
      <span className={styles.number} key={value}>{value.toLocaleString(locale)}</span>
    </strong>
  );
}
