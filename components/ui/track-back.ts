"use client";

import { useEffectEvent, useLayoutEffect } from "react";
import { flushSync } from "react-dom";

type Layer = { id: number; previous?: number; close?: () => void };

const layers: Layer[] = [];
let sequence = 0;
let leaving = false;
let returning: Promise<void> | undefined;

// The browser scrolls back to where the layer was opened; undo that before it is painted.
// history.scrollRestoration cannot do it: a link followed from a layer would leave the page on "manual".
function keepScroll() {
  const { scrollX: left, scrollY: top } = window;
  requestAnimationFrame(() => window.scrollTo({ left, top, behavior: "instant" }));
}

function back() {
  const layer = layers.at(-1);
  const close = layer?.close;
  if (!layer || !close || history.state?.overlay !== layer.previous) return;
  keepScroll();
  flushSync(close);
  if (layer.close) {
    history.pushState({ overlay: layer.id }, "");
    return;
  }
  layers.pop();
  if (!layers.length) window.removeEventListener("popstate", back);
}

export function trackBack(close: () => void) {
  // After a reload history keeps the old numbers: new ones have to be above them.
  sequence = Math.max(sequence, history.state?.overlay ?? 0);
  const top = layers.at(-1);
  const reuse = top && !top.close && history.state?.overlay === top.id;
  if (top?.close && history.state?.overlay !== top.id) {
    history.replaceState({ ...history.state, overlay: top.id }, "");
  }
  const layer = reuse ? top : { id: ++sequence, previous: history.state?.overlay, close };
  layer.close = close;
  if (!reuse) {
    history.pushState({ overlay: layer.id }, "");
    layers.push(layer);
    window.addEventListener("popstate", back);
  }

  return () => {
    layer.close = undefined;
    queueMicrotask(() => {
      const current = layers.at(-1)?.id;
      let count = 0;
      while (layers.length && !layers.at(-1)?.close) {
        layers.pop();
        count++;
      }
      if (!layers.length) window.removeEventListener("popstate", back);
      if (leaving) {
        leaving = false;
        return;
      }
      if (history.state?.overlay !== current) return;
      if (!count) return;
      returning = new Promise(done => window.addEventListener("popstate", () => {
        returning = undefined;
        keepScroll();
        done();
      }, { once: true }));
      if (count === 1) history.back();
      else history.go(-count);
    });
  };
}

// A refresh under way while history moves back makes Next load the whole page again.
export async function afterBack(run: () => void) {
  await new Promise(done => setTimeout(done));
  await returning;
  run();
}

export function closeForLink(close: () => void) {
  leaving = true;
  close();
}

export function useOverlayBack(onClose: () => void, active = true) {
  const dismiss = useEffectEvent(onClose);
  useLayoutEffect(() => {
    if (active) return trackBack(() => dismiss());
  }, [active]);
}

// Back shows pages as they were before the person joined this group.
export function refreshAfterLeaving(path: string, refresh: () => void) {
  window.addEventListener("popstate", function left() {
    if (location.pathname === path) return;
    window.removeEventListener("popstate", left);
    setTimeout(refresh);
  });
}
