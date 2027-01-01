"use client";

import type { LucideIcon } from "lucide-react";

export type MenuItem = { label: string; icon: LucideIcon; onSelect: () => void };

export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  if (!items.length) return null;
  return (
    <div role="group" aria-label={label}>
      {items.map((item) => (
        <button key={item.label} type="button" onClick={item.onSelect}>{item.label}</button>
      ))}
    </div>
  );
}
