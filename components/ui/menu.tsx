"use client";

import { Ellipsis, type LucideIcon } from "lucide-react";
import { useRef, useState } from "react";
import { IconButton } from "./icon-button";
import { Overlay } from "./overlay";
import styles from "./controls.module.css";

export type MenuItem = { label: string; icon: LucideIcon; onSelect: () => void };

export function menuIndex(key: string, current: number, count: number) {
  switch (key) {
    case "ArrowDown": return (current + 1) % count;
    case "ArrowUp": return (current + count - 1) % count;
    case "Home": return 0;
    case "End": return count - 1;
  }
}

export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <>
      <IconButton
        ref={trigger}
        label={label}
        icon={Ellipsis}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={event => {
          event.stopPropagation();
          event.currentTarget.focus();
          setOpen(true);
        }}
      />
      {open && (
        <Overlay title={label} kind="menu" anchor={trigger} onClose={() => setOpen(false)}>
          <div role="menu" aria-label={label} onKeyDown={event => {
            const rows = Array.from(event.currentTarget.querySelectorAll("button"));
            const index = menuIndex(event.key, rows.indexOf(event.target as HTMLButtonElement), rows.length);
            if (index === undefined) return;
            event.preventDefault();
            rows[index].focus();
          }}>
            {items.map(({ label, icon: Icon, onSelect }) => (
              <button key={label} className={styles.item} type="button" role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onSelect();
                }}>
                <Icon size={22} strokeWidth={1.75} aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </Overlay>
      )}
    </>
  );
}
