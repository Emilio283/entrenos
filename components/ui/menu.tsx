"use client";

import { Ellipsis, Trash, Trash2, UserMinus, type LucideIcon } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { IconButton } from "./icon-button";
import { Confirmation, type ConfirmationProps } from "./confirmation";
import { useDisclosure } from "./disclosure";
import { followAnchor } from "./position";
import styles from "./controls.module.css";

export type MenuItem = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void | boolean | Promise<void | boolean>;
  confirm?: Omit<ConfirmationProps, "onCancel" | "onConfirm">;
};

function destructive(item: MenuItem) {
  return item.confirm?.danger ?? [Trash, Trash2, UserMinus].includes(item.icon);
}

export function menuRows(items: MenuItem[]) {
  return items.map(item => ({ ...item, danger: destructive(item) }))
    .sort((a, b) => Number(a.danger) - Number(b.danger));
}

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
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const [step, setStep] = useState<string | null>();
  const selected = items.find(item => item.label === step);
  const open = step != null && items.length > 0;
  const close = () => setStep(null);
  useDisclosure(open && !selected?.confirm, panel, trigger, close, "pointerdown");

  useLayoutEffect(() => {
    if (!open) return;
    const node = panel.current!;
    node.showPopover?.();
    node.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    const stop = followAnchor(node, trigger.current!, "menu");
    return () => {
      stop();
      node.hidePopover?.();
    };
  }, [open]);

  if (!items.length) return null;
  return (
    <>
      <IconButton
        ref={trigger}
        label={label}
        icon={Ellipsis}
        aria-haspopup="menu"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        disabled={!!selected?.confirm?.busyLabel}
        onClick={event => {
          event.stopPropagation();
          if (panel.current?.querySelector('[aria-busy="true"]')) return;
          event.currentTarget.focus();
          setStep(open ? null : "");
        }}
      />
      {step !== undefined && <div id={id} ref={panel} className={styles.menu} popover="manual" inert={!open}
        onClick={event => event.stopPropagation()}>
        {selected?.confirm ? (
          <Confirmation {...selected.confirm} returnFocus={trigger} onCancel={close}
            onConfirm={async () => {
              if (await selected.onSelect() !== false) close();
            }} />
        ) : (
          <div className={styles.actions} role="menu" aria-label={label} onKeyDown={event => {
            if (event.key === "Tab") {
              close();
              trigger.current?.focus();
              return;
            }
            const rows = Array.from(event.currentTarget.querySelectorAll("button"));
            const index = menuIndex(event.key, rows.indexOf(event.target as HTMLButtonElement), rows.length);
            if (index === undefined) return;
            event.preventDefault();
            rows[index].focus();
          }}>
            {menuRows(items).map(({ label, icon: Icon, onSelect, confirm, danger }) => (
              <button key={label} data-danger={danger} data-press="" className={styles.item} type="button" role="menuitem"
                onClick={() => {
                  if (confirm) return setStep(label);
                  close();
                  trigger.current?.focus({ preventScroll: true });
                  onSelect();
                }}>
                <Icon size={20} strokeWidth={1.75} aria-hidden />
                {label}
              </button>
            ))}
          </div>
        )}
      </div>}
    </>
  );
}
