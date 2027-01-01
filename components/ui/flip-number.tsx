"use client";

import { useText } from "@/components/language";
import styles from "./controls.module.css";

export function FlipNumber({ value, tiles = false }: { value: number; tiles?: boolean }) {
  const { locale } = useText();
  const total = value.toLocaleString(locale);
  const digits = tiles ? Array.from(value.toLocaleString(locale, { useGrouping: false })) : [total];
  return (
    <strong aria-live="polite" aria-label={total} className={tiles ? styles.score : undefined}>
      {digits.map((digit, index) => (
        <span aria-hidden className={styles.number} key={digits.length - index + "-" + digit}>{digit}</span>
      ))}
    </strong>
  );
}
