"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { afterBack, useOverlayBack } from "../ui/track-back";
import { useRefresh } from "../ui/use-refresh";

type Exit = () => void;

export function useNameSave(save: (data: { name: string }) => Promise<boolean>, back: Exit) {
  const input = useRef<HTMLInputElement>(null);
  const confirmed = useRef<{ field: HTMLInputElement; name: string } | null>(null);
  const pending = useRef<Promise<void> | null>(null);
  const exit = useRef<Exit | undefined>(undefined);
  const [editing, edit] = useState(false);
  const refresh = useRefresh();

  function commit(leave?: Exit) {
    const field = input.current;
    if (!field) return;
    if (pending.current) {
      exit.current ??= leave;
      return pending.current;
    }
    const previous = confirmed.current?.field === field ? confirmed.current.name : field.defaultValue;
    const value = field.value.trim() || previous;
    if (value.length > 40) return;
    const changed = value !== previous;
    if (!changed && !editing && field.value === previous) return leave?.();
    exit.current = leave;
    field.readOnly = true;
    const finish = async () => {
      const saved = await (changed ? save({ name: value }) : true);
      if (!saved || input.current !== field) return;
      confirmed.current = { field, name: value };
      field.value = value;
      // Remove the temporary Back entry before replaying a link or going back again.
      flushSync(() => edit(false));
      await afterBack(() => {
        if (input.current !== field) return;
        exit.current?.();
        if (changed) void refresh();
      });
    };
    pending.current = finish().finally(() => {
      field.readOnly = false;
      pending.current = null;
      exit.current = undefined;
    });
    return pending.current;
  }

  useOverlayBack(() => { void commit(back); }, editing);
  useLayoutEffect(() => {
    if (!editing) return;
    // Keep a pointer press on a destination from starting a separate blur save before click.
    function press(event: MouseEvent) {
      if (event.button === 0 && document.activeElement === input.current && event.target instanceof Element &&
        event.target.closest("a[href], [data-editor-back], button[type=submit]")) event.preventDefault();
    }
    function navigate(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey ||
        event.shiftKey || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.hasAttribute("download")) return;
      event.preventDefault();
      event.stopPropagation();
      void commit(() => link.click());
    }
    window.addEventListener("mousedown", press, true);
    window.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("mousedown", press, true);
      window.removeEventListener("click", navigate, true);
    };
  });
  return { input, commit, edit };
}
