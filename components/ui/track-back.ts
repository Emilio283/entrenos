"use client";

import { useEffectEvent, useLayoutEffect } from "react";
import { flushSync } from "react-dom";

type Layer = { id: number; position: ScrollToOptions; returnScroll?: ScrollToOptions; previous?: number; close?: () => void };

const layers: Layer[] = [];
let sequence = 0;
let leaving = false;
let closing = false;
const waiting = new Set<() => void>();
let returning: Promise<void> | undefined;

// The browser scrolls back to where the layer was opened; undo that before it is painted.
// history.scrollRestoration cannot do it: a link followed from a layer would leave the page on "manual".
function position(): ScrollToOptions {
  return { left: window.scrollX, top: window.scrollY, behavior: "instant" };
}

function keepScroll(point = position()) {
  requestAnimationFrame(() => window.scrollTo(point));
}

function back() {
  if (returning) return;
  const layer = layers.at(-1);
  const close = layer?.close;
  if (!layer || !close || history.state?.overlay !== layer.previous) return;
  const before = position();
  closing = true;
  try {
    flushSync(close);
  } finally {
    closing = false;
  }
  if (layer.close) {
    keepScroll(layer.position);
    // A step opened meanwhile has restored this entry below its own.
    if (layers.at(-1) === layer) history.pushState({ overlay: layer.id }, "");
    return;
  }
  keepScroll(layer.returnScroll ?? before);
  // Closing may have opened the next layer already.
  layers.splice(layers.indexOf(layer), 1);
  if (!layers.length) window.removeEventListener("popstate", back);
}

export function trackBack(close: () => void, returnScroll?: ScrollToOptions) {
  if (returning) {
    let release: (() => void) | undefined;
    const open = () => { release = trackBack(close, returnScroll); };
    waiting.add(open);
    return () => {
      if (release) release();
      else if (waiting.delete(open)) leaving = false;
    };
  }
  // After a reload history keeps the old numbers: new ones have to be above them.
  sequence = Math.max(sequence, history.state?.overlay ?? 0);
  const top = layers.at(-1);
  const reuse = top && !top.close && history.state?.overlay === top.id;
  if (top?.close && history.state?.overlay !== top.id) {
    // Back is already on the entry before this layer; a refresh only erased the mark.
    if (closing) history.pushState({ overlay: top.id }, "");
    else history.replaceState({ ...history.state, overlay: top.id }, "");
  }
  const layer: Layer = reuse ? top : { id: ++sequence, position: position(), previous: history.state?.overlay, close };
  layer.close = close;
  layer.returnScroll = returnScroll;
  if (!reuse) {
    history.pushState({ overlay: layer.id }, "");
    layers.push(layer);
    window.addEventListener("popstate", back);
  }

  function rememberScroll() {
    if (history.state?.overlay === layer.id) layer.position = position();
  }
  window.addEventListener("scroll", rememberScroll);
  return () => {
    window.removeEventListener("scroll", rememberScroll);
    layer.close = undefined;
    queueMicrotask(() => {
      const current = layers.at(-1)?.id;
      let count = 0;
      let target: ScrollToOptions | undefined;
      while (layers.length && !layers.at(-1)?.close) {
        target = layers.pop()?.returnScroll ?? target;
        count++;
      }
      if (!layers.length) window.removeEventListener("popstate", back);
      if (leaving) {
        leaving = false;
        return;
      }
      if (history.state?.overlay !== current) return;
      if (!count) return;
      returning = new Promise(done => {
        const timeout = setTimeout(landed, 1000);
        function landed(event?: Event) {
          clearTimeout(timeout);
          window.removeEventListener("popstate", landed);
          returning = undefined;
          if (event) keepScroll(target);
          for (const open of waiting) open();
          waiting.clear();
          done();
        }
        window.addEventListener("popstate", landed);
      });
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

export function useOverlayBack(onClose: () => void, active = true, returnScroll?: ScrollToOptions) {
  const dismiss = useEffectEvent(onClose);
  useLayoutEffect(() => {
    if (active) return trackBack(() => dismiss(), returnScroll);
  }, [active, returnScroll]);
}

// Back shows pages as they were before the person joined this group.
export function refreshAfterLeaving(path: string, refresh: () => void) {
  window.addEventListener("popstate", function left() {
    if (location.pathname === path) return;
    window.removeEventListener("popstate", left);
    setTimeout(refresh);
  });
}
