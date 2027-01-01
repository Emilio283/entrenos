type Layer = { id: number; close?: () => void };

const layers: Layer[] = [];
let sequence = 0;

function back() {
  const layer = layers.at(-1);
  if (!layer || history.state?.overlay === layer.id) return;
  layers.pop();
  if (!layers.length) window.removeEventListener("popstate", back);
  layer.close?.();
}

export function trackBack(close: () => void) {
  const top = layers.at(-1);
  const reuse = top && !top.close && history.state?.overlay === top.id;
  const layer = reuse ? top : { id: ++sequence, close };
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
      if (history.state?.overlay !== current) return;
      if (count === 1) history.back();
      if (count > 1) history.go(-count);
    });
  };
}
